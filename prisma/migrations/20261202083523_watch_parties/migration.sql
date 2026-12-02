-- CreateEnum
CREATE TYPE "PartyRole" AS ENUM ('HOST', 'ADMIN', 'MEMBER');

-- CreateTable
CREATE TABLE "parties" (
    "id" TEXT NOT NULL,
    "host_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "episode_key" TEXT NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT true,
    "position_s" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "state_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lock_tracks" BOOLEAN NOT NULL DEFAULT false,
    "audio_track" INTEGER NOT NULL DEFAULT 0,
    "subtitle_track" TEXT NOT NULL DEFAULT 'auto',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_active_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "party_members" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "user_id" TEXT,
    "guest_name" TEXT,
    "guest_token_hash" TEXT,
    "role" "PartyRole" NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "party_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "party_messages" (
    "id" TEXT NOT NULL,
    "party_id" TEXT NOT NULL,
    "member_id" TEXT,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "party_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "parties_host_id_idx" ON "parties"("host_id");

-- CreateIndex
CREATE UNIQUE INDEX "party_members_guest_token_hash_key" ON "party_members"("guest_token_hash");

-- CreateIndex
CREATE INDEX "party_members_party_id_idx" ON "party_members"("party_id");

-- CreateIndex
CREATE UNIQUE INDEX "party_members_party_id_user_id_key" ON "party_members"("party_id", "user_id");

-- CreateIndex
CREATE INDEX "party_messages_party_id_created_at_idx" ON "party_messages"("party_id", "created_at");

-- AddForeignKey
ALTER TABLE "parties" ADD CONSTRAINT "parties_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "party_members" ADD CONSTRAINT "party_members_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "party_members" ADD CONSTRAINT "party_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "party_messages" ADD CONSTRAINT "party_messages_party_id_fkey" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "party_messages" ADD CONSTRAINT "party_messages_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "party_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

