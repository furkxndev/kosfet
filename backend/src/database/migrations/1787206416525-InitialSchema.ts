import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1787206416525 implements MigrationInterface {
  name = 'InitialSchema1787206416525';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Every primary key defaults to uuid_generate_v4(), which lives in
    // uuid-ossp. synchronize creates the extension implicitly; a migration
    // run against a clean database has to ask for it.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(
      `CREATE TABLE "user_stats" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "totalRuns" integer NOT NULL DEFAULT '0', "totalDistanceM" double precision NOT NULL DEFAULT '0', "totalDurationS" integer NOT NULL DEFAULT '0', "totalXp" integer NOT NULL DEFAULT '0', "level" integer NOT NULL DEFAULT '1', "ownedCells" integer NOT NULL DEFAULT '0', "ownedAreaM2" double precision NOT NULL DEFAULT '0', "cellsGained" integer NOT NULL DEFAULT '0', "cellsStolen" integer NOT NULL DEFAULT '0', "cellsLost" integer NOT NULL DEFAULT '0', "areaGainedM2" double precision NOT NULL DEFAULT '0', "areaStolenM2" double precision NOT NULL DEFAULT '0', "areaLostM2" double precision NOT NULL DEFAULT '0', "longestRunM" double precision NOT NULL DEFAULT '0', "bestPaceSPerKm" double precision, "currentStreakDays" integer NOT NULL DEFAULT '0', "longestStreakDays" integer NOT NULL DEFAULT '0', "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_1ef59671d5359ff63ae55ae4efa" UNIQUE ("userId"), CONSTRAINT "REL_1ef59671d5359ff63ae55ae4ef" UNIQUE ("userId"), CONSTRAINT "PK_f55fb5b508e96b05303efae93e5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying(255) NOT NULL, "username" character varying(32) NOT NULL, "displayName" character varying(64) NOT NULL, "passwordHash" character varying(255) NOT NULL, "avatarUrl" character varying(512), "color" character varying(7) NOT NULL, "city" character varying(120), "country" character varying(2), "bio" character varying(280), "isActive" boolean NOT NULL DEFAULT true, "isBanned" boolean NOT NULL DEFAULT false, "trustScore" integer NOT NULL DEFAULT '100', "lastRunAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c972549fe46c0a5790435d72e6" ON "users"  ("city") `,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "tokenHash" character varying(255) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "revokedAt" TIMESTAMP WITH TIME ZONE, "userAgent" character varying(255), "ip" character varying(64), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_610102b60fea1455310ccd299d" ON "refresh_tokens"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c25bc63d248ca90e8dcc1d92d0" ON "refresh_tokens"  ("tokenHash") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."friendships_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'BLOCKED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "friendships" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "requesterId" uuid NOT NULL, "addresseeId" uuid NOT NULL, "status" "public"."friendships_status_enum" NOT NULL DEFAULT 'PENDING', "respondedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ae267b922c295ac548dd498e540" UNIQUE ("requesterId", "addresseeId"), CONSTRAINT "PK_08af97d0be72942681757f07bc8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_4f47ed519abe1ced044af26042" ON "friendships"  ("requesterId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c6ee540bba37d2b09b12dddd28" ON "friendships"  ("addresseeId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."runs_status_enum" AS ENUM('ACTIVE', 'COMPLETED', 'CANCELLED', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."runs_activitytype_enum" AS ENUM('RUN', 'WALK')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."runs_anticheatverdict_enum" AS ENUM('CLEAN', 'SUSPICIOUS', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "status" "public"."runs_status_enum" NOT NULL DEFAULT 'ACTIVE', "activityType" "public"."runs_activitytype_enum" NOT NULL DEFAULT 'RUN', "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "finishedAt" TIMESTAMP WITH TIME ZONE, "durationS" integer NOT NULL DEFAULT '0', "movingDurationS" integer NOT NULL DEFAULT '0', "distanceM" double precision NOT NULL DEFAULT '0', "avgSpeedMps" double precision NOT NULL DEFAULT '0', "maxSpeedMps" double precision NOT NULL DEFAULT '0', "avgPaceSPerKm" double precision, "elevationGainM" double precision NOT NULL DEFAULT '0', "cellsGained" integer NOT NULL DEFAULT '0', "cellsStolen" integer NOT NULL DEFAULT '0', "cellsDefended" integer NOT NULL DEFAULT '0', "areaGainedM2" double precision NOT NULL DEFAULT '0', "areaStolenM2" double precision NOT NULL DEFAULT '0', "areaLostM2" double precision NOT NULL DEFAULT '0', "xpEarned" integer NOT NULL DEFAULT '0', "capturedCells" text array NOT NULL DEFAULT '{}', "startLat" double precision, "startLng" double precision, "endLat" double precision, "endLng" double precision, "city" character varying(120), "country" character varying(2), "trustScore" integer NOT NULL DEFAULT '100', "antiCheatVerdict" "public"."runs_anticheatverdict_enum" NOT NULL DEFAULT 'CLEAN', "antiCheatFlags" jsonb, "pointCount" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_46d6a1e257c38ba58f1a3c30836" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_336a74d21129fee621d57b0179" ON "runs"  ("userId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_960d03633e2a14a4bdf668aa1e" ON "runs"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_880744d66b7000a56bdc34457b" ON "runs"  ("city") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_85e4dee52031b1cc5ed7b542c1" ON "runs"  ("userId", "startedAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "run_track_points" ("id" BIGSERIAL NOT NULL, "runId" uuid NOT NULL, "seq" integer NOT NULL, "lat" double precision NOT NULL, "lng" double precision NOT NULL, "altitude" double precision, "accuracyM" double precision, "speedMps" double precision, "headingDeg" double precision, "recordedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "isMocked" boolean NOT NULL DEFAULT false, "isOutlier" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_e8780060da3be92d778b079bfa5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3bf9d3a16494f6e857b75ae298" ON "run_track_points"  ("runId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_3a247586be540eee811e47392b" ON "run_track_points"  ("runId", "seq") `,
    );
    await queryRunner.query(
      `CREATE TABLE "territory_captures" ("id" BIGSERIAL NOT NULL, "h3Index" character varying(20) NOT NULL, "runId" uuid NOT NULL, "fromUserId" uuid, "toUserId" uuid NOT NULL, "areaM2" double precision NOT NULL DEFAULT '0', "capturedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9517ceb7aac76501ff859e52195" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_133cfa92abb901d94579095ae0" ON "territory_captures"  ("h3Index") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fc076271a74a3b9828e63a7eca" ON "territory_captures"  ("runId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a59f8c363ee4ebff31a9d1fcd0" ON "territory_captures"  ("fromUserId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ed96acc9cb7c69dc9f74bcb77" ON "territory_captures"  ("toUserId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8731de566411732bd6258f60df" ON "territory_captures"  ("capturedAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "territory_cells" ("h3Index" character varying(20) NOT NULL, "resolution" smallint NOT NULL, "ownerId" uuid NOT NULL, "areaM2" double precision NOT NULL DEFAULT '0', "centroidLat" double precision NOT NULL DEFAULT '0', "centroidLng" double precision NOT NULL DEFAULT '0', "city" character varying(120), "country" character varying(2), "capturedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "capturedByRunId" uuid, "lastVisitedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "visitCount" integer NOT NULL DEFAULT '1', "captureCount" integer NOT NULL DEFAULT '1', CONSTRAINT "PK_1f37254ee17a2b081c0f97439a1" PRIMARY KEY ("h3Index"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6e4447ac010841e7a0f03b25a6" ON "territory_cells"  ("city") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d74500c92595e8786f80f04584" ON "territory_cells"  ("ownerId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_01885c4267ce5d80af9e8e53a3" ON "territory_cells"  ("centroidLat", "centroidLng") `,
    );
    await queryRunner.query(
      `ALTER TABLE "user_stats" ADD CONSTRAINT "FK_1ef59671d5359ff63ae55ae4efa" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_610102b60fea1455310ccd299de" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "friendships" ADD CONSTRAINT "FK_4f47ed519abe1ced044af260420" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "friendships" ADD CONSTRAINT "FK_c6ee540bba37d2b09b12dddd282" FOREIGN KEY ("addresseeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" ADD CONSTRAINT "FK_336a74d21129fee621d57b01799" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "run_track_points" ADD CONSTRAINT "FK_3bf9d3a16494f6e857b75ae298c" FOREIGN KEY ("runId") REFERENCES "runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "territory_cells" ADD CONSTRAINT "FK_d74500c92595e8786f80f04584c" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "territory_cells" DROP CONSTRAINT "FK_d74500c92595e8786f80f04584c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "run_track_points" DROP CONSTRAINT "FK_3bf9d3a16494f6e857b75ae298c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "runs" DROP CONSTRAINT "FK_336a74d21129fee621d57b01799"`,
    );
    await queryRunner.query(
      `ALTER TABLE "friendships" DROP CONSTRAINT "FK_c6ee540bba37d2b09b12dddd282"`,
    );
    await queryRunner.query(
      `ALTER TABLE "friendships" DROP CONSTRAINT "FK_4f47ed519abe1ced044af260420"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_610102b60fea1455310ccd299de"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_stats" DROP CONSTRAINT "FK_1ef59671d5359ff63ae55ae4efa"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_01885c4267ce5d80af9e8e53a3"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d74500c92595e8786f80f04584"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6e4447ac010841e7a0f03b25a6"`,
    );
    await queryRunner.query(`DROP TABLE "territory_cells"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8731de566411732bd6258f60df"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_2ed96acc9cb7c69dc9f74bcb77"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a59f8c363ee4ebff31a9d1fcd0"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_fc076271a74a3b9828e63a7eca"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_133cfa92abb901d94579095ae0"`,
    );
    await queryRunner.query(`DROP TABLE "territory_captures"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3a247586be540eee811e47392b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3bf9d3a16494f6e857b75ae298"`,
    );
    await queryRunner.query(`DROP TABLE "run_track_points"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_85e4dee52031b1cc5ed7b542c1"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_880744d66b7000a56bdc34457b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_960d03633e2a14a4bdf668aa1e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_336a74d21129fee621d57b0179"`,
    );
    await queryRunner.query(`DROP TABLE "runs"`);
    await queryRunner.query(`DROP TYPE "public"."runs_anticheatverdict_enum"`);
    await queryRunner.query(`DROP TYPE "public"."runs_activitytype_enum"`);
    await queryRunner.query(`DROP TYPE "public"."runs_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c6ee540bba37d2b09b12dddd28"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_4f47ed519abe1ced044af26042"`,
    );
    await queryRunner.query(`DROP TABLE "friendships"`);
    await queryRunner.query(`DROP TYPE "public"."friendships_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c25bc63d248ca90e8dcc1d92d0"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_610102b60fea1455310ccd299d"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c972549fe46c0a5790435d72e6"`,
    );
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TABLE "user_stats"`);
  }
}
