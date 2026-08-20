import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { FriendDto } from './dto/friend.dto';
import {
  FriendRequestDirection,
  FriendRequestDto,
  FriendRequestUserDto,
} from './dto/friend-request.dto';
import { RespondFriendRequestDto } from './dto/respond-friend-request.dto';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';
import { Friendship, FriendshipStatus } from './entities/friendship.entity';

/**
 * Friend graph.
 *
 * A `friendships` row is directional (`requesterId` → `addresseeId`) but an
 * ACCEPTED row represents a *mutual* friendship: every read must therefore
 * match `(requesterId = :id OR addresseeId = :id)` and return the other side.
 */
@Injectable()
export class FriendsService {
  private readonly logger = new Logger(FriendsService.name);

  constructor(
    @InjectRepository(Friendship)
    private readonly friendshipRepo: Repository<Friendship>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  /** Accepted friends of `userId`, richest territory first. */
  async listFriends(userId: string): Promise<FriendDto[]> {
    const rows = await this.friendshipRepo.find({
      where: [
        { requesterId: userId, status: FriendshipStatus.ACCEPTED },
        { addresseeId: userId, status: FriendshipStatus.ACCEPTED },
      ],
    });

    if (rows.length === 0) {
      return [];
    }

    // Defensive: a duplicated pair (one row per direction) must yield one friend.
    const byFriendId = new Map<string, Friendship>();
    for (const row of rows) {
      const friendId = this.otherSideOf(row, userId);
      const kept = byFriendId.get(friendId);
      if (!kept || this.friendsSinceOf(row) < this.friendsSinceOf(kept)) {
        byFriendId.set(friendId, row);
      }
    }

    const friends = await this.userRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.stats', 'stats')
      .where('u.id IN (:...ids)', { ids: [...byFriendId.keys()] })
      .orderBy('stats.ownedAreaM2', 'DESC', 'NULLS LAST')
      .addOrderBy('u.username', 'ASC')
      .getMany();

    const dtos: FriendDto[] = [];
    for (const friend of friends) {
      const friendship = byFriendId.get(friend.id);
      if (!friendship) {
        continue;
      }
      dtos.push(this.toFriendDto(friendship, friend));
    }
    return dtos;
  }

  /** Ids of every accepted friend — used by the friends-scoped leaderboard. */
  async listFriendIds(userId: string): Promise<string[]> {
    const rows = await this.friendshipRepo.find({
      where: [
        { requesterId: userId, status: FriendshipStatus.ACCEPTED },
        { addresseeId: userId, status: FriendshipStatus.ACCEPTED },
      ],
      select: { id: true, requesterId: true, addresseeId: true },
    });

    const ids = new Set<string>();
    for (const row of rows) {
      ids.add(this.otherSideOf(row, userId));
    }
    ids.delete(userId);
    return [...ids];
  }

  /** True when `a` and `b` have an ACCEPTED row in either direction. */
  async areFriends(a: string, b: string): Promise<boolean> {
    if (!a || !b || a === b) {
      return false;
    }

    const count = await this.friendshipRepo.count({
      where: [
        {
          requesterId: a,
          addresseeId: b,
          status: FriendshipStatus.ACCEPTED,
        },
        {
          requesterId: b,
          addresseeId: a,
          status: FriendshipStatus.ACCEPTED,
        },
      ],
    });

    return count > 0;
  }

  /** Pending requests addressed to (`incoming`) or sent by (`outgoing`) the user. */
  async listRequests(
    userId: string,
    direction: FriendRequestDirection,
  ): Promise<FriendRequestDto[]> {
    const where =
      direction === 'outgoing'
        ? { requesterId: userId, status: FriendshipStatus.PENDING }
        : { addresseeId: userId, status: FriendshipStatus.PENDING };

    const rows = await this.friendshipRepo.find({
      where,
      order: { createdAt: 'DESC' },
    });

    if (rows.length === 0) {
      return [];
    }

    const others = await this.loadUsersWithStats(
      rows.map((row) => this.otherSideOf(row, userId)),
    );

    const dtos: FriendRequestDto[] = [];
    for (const row of rows) {
      const other = others.get(this.otherSideOf(row, userId));
      if (!other) {
        // The counterpart account was deleted between the two queries.
        continue;
      }
      dtos.push(this.toRequestDto(row, userId, other));
    }
    return dtos;
  }

  // ---------------------------------------------------------------------------
  // Writes
  // ---------------------------------------------------------------------------

  /**
   * Sends a friend request. When the target has already invited the caller,
   * the pending request is auto-accepted instead of creating a mirror row.
   */
  async sendRequest(
    userId: string,
    dto: SendFriendRequestDto,
  ): Promise<FriendRequestDto> {
    const target = await this.resolveTarget(dto);

    if (target.id === userId) {
      throw new BadRequestException('Kendini arkadaş olarak ekleyemezsin.');
    }

    const existing = await this.friendshipRepo.find({
      where: [
        { requesterId: userId, addresseeId: target.id },
        { requesterId: target.id, addresseeId: userId },
      ],
    });

    if (existing.some((row) => row.status === FriendshipStatus.BLOCKED)) {
      throw new ForbiddenException(
        'Bu kullanıcıyla arkadaşlık kurman engellendi.',
      );
    }

    if (existing.some((row) => row.status === FriendshipStatus.ACCEPTED)) {
      throw new ConflictException('Zaten arkadaşsınız.');
    }

    const outgoing = existing.find((row) => row.requesterId === userId);
    const incoming = existing.find((row) => row.addresseeId === userId);

    if (outgoing?.status === FriendshipStatus.PENDING) {
      throw new ConflictException(
        'Bu kullanıcıya zaten bir arkadaşlık isteği gönderdin.',
      );
    }

    // They invited us first → accept their request instead of mirroring it.
    if (incoming?.status === FriendshipStatus.PENDING) {
      incoming.status = FriendshipStatus.ACCEPTED;
      incoming.respondedAt = new Date();
      const accepted = await this.friendshipRepo.save(incoming);
      this.logger.log(
        `Friend request ${accepted.id} auto-accepted (mutual invite) for user ${userId}`,
      );
      return this.toRequestDto(accepted, userId, target);
    }

    // Re-open a previously declined request rather than violating UNIQUE(pair).
    if (outgoing) {
      outgoing.status = FriendshipStatus.PENDING;
      outgoing.respondedAt = null;
      const reopened = await this.friendshipRepo.save(outgoing);
      return this.toRequestDto(reopened, userId, target);
    }

    const created = await this.friendshipRepo.save(
      this.friendshipRepo.create({
        requesterId: userId,
        addresseeId: target.id,
        status: FriendshipStatus.PENDING,
        respondedAt: null,
      }),
    );

    return this.toRequestDto(created, userId, target);
  }

  /**
   * Accept / decline (addressee only) or block (either side) a request.
   */
  async respondToRequest(
    userId: string,
    requestId: string,
    dto: RespondFriendRequestDto,
  ): Promise<FriendRequestDto> {
    const request = await this.friendshipRepo.findOne({
      where: { id: requestId },
    });

    if (!request) {
      throw new NotFoundException('Arkadaşlık isteği bulunamadı.');
    }

    if (request.requesterId !== userId && request.addresseeId !== userId) {
      throw new ForbiddenException('Bu isteğe yanıt verme yetkin yok.');
    }

    if (dto.action === 'block') {
      request.status = FriendshipStatus.BLOCKED;
      request.respondedAt = new Date();
    } else {
      if (request.addresseeId !== userId) {
        throw new ForbiddenException(
          'Bu isteği yalnızca isteği alan kullanıcı yanıtlayabilir.',
        );
      }
      if (request.status !== FriendshipStatus.PENDING) {
        throw new ConflictException('Bu istek daha önce yanıtlanmış.');
      }
      request.status =
        dto.action === 'accept'
          ? FriendshipStatus.ACCEPTED
          : FriendshipStatus.DECLINED;
      request.respondedAt = new Date();
    }

    const saved = await this.friendshipRepo.save(request);
    const other = await this.userRepo.findOne({
      where: { id: this.otherSideOf(saved, userId) },
      relations: { stats: true },
    });

    if (!other) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    return this.toRequestDto(saved, userId, other);
  }

  /** Removes the accepted friendship in either direction. */
  async removeFriend(userId: string, otherUserId: string): Promise<void> {
    if (userId === otherUserId) {
      throw new BadRequestException('Kendini arkadaş listenden çıkaramazsın.');
    }

    const rows = await this.friendshipRepo.find({
      where: [
        {
          requesterId: userId,
          addresseeId: otherUserId,
          status: FriendshipStatus.ACCEPTED,
        },
        {
          requesterId: otherUserId,
          addresseeId: userId,
          status: FriendshipStatus.ACCEPTED,
        },
      ],
    });

    if (rows.length === 0) {
      throw new NotFoundException('Bu kullanıcı arkadaş listende değil.');
    }

    await this.friendshipRepo.remove(rows);
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  /** Resolves the request target from exactly one of `userId` / `username`. */
  private async resolveTarget(dto: SendFriendRequestDto): Promise<User> {
    const byId = typeof dto.userId === 'string' && dto.userId.trim().length > 0;
    const byUsername =
      typeof dto.username === 'string' && dto.username.trim().length > 0;

    if (byId === byUsername) {
      throw new BadRequestException(
        'Yalnızca "userId" veya "username" alanlarından birini gönder.',
      );
    }

    const target = byId
      ? await this.userRepo.findOne({
          where: { id: dto.userId as string },
          relations: { stats: true },
        })
      : await this.userRepo
          .createQueryBuilder('u')
          .leftJoinAndSelect('u.stats', 'stats')
          .where('LOWER(u.username) = LOWER(:username)', {
            username: (dto.username as string).trim(),
          })
          .getOne();

    if (!target || !target.isActive) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    return target;
  }

  private async loadUsersWithStats(ids: string[]): Promise<Map<string, User>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) {
      return new Map<string, User>();
    }

    const users = await this.userRepo.find({
      where: { id: In(unique) },
      relations: { stats: true },
    });

    return new Map(users.map((user) => [user.id, user]));
  }

  private otherSideOf(friendship: Friendship, userId: string): string {
    return friendship.requesterId === userId
      ? friendship.addresseeId
      : friendship.requesterId;
  }

  private friendsSinceOf(friendship: Friendship): Date {
    return friendship.respondedAt ?? friendship.createdAt;
  }

  private levelOf(user: User): number {
    return user.stats?.level ?? 1;
  }

  private toFriendDto(friendship: Friendship, friend: User): FriendDto {
    const stats = friend.stats;
    return {
      friendshipId: friendship.id,
      userId: friend.id,
      username: friend.username,
      displayName: friend.displayName,
      avatarUrl: friend.avatarUrl ?? null,
      color: friend.color,
      city: friend.city ?? null,
      level: stats?.level ?? 1,
      ownedCells: stats?.ownedCells ?? 0,
      ownedAreaM2: stats?.ownedAreaM2 ?? 0,
      totalXp: stats?.totalXp ?? 0,
      totalDistanceM: stats?.totalDistanceM ?? 0,
      friendsSince: this.friendsSinceOf(friendship).toISOString(),
    };
  }

  private toRequestDto(
    friendship: Friendship,
    viewerId: string,
    other: User,
  ): FriendRequestDto {
    const user: FriendRequestUserDto = {
      userId: other.id,
      username: other.username,
      displayName: other.displayName,
      avatarUrl: other.avatarUrl ?? null,
      color: other.color,
      level: this.levelOf(other),
    };

    return {
      id: friendship.id,
      status: friendship.status,
      direction: friendship.requesterId === viewerId ? 'outgoing' : 'incoming',
      user,
      createdAt: friendship.createdAt.toISOString(),
      respondedAt: friendship.respondedAt
        ? friendship.respondedAt.toISOString()
        : null,
    };
  }
}
