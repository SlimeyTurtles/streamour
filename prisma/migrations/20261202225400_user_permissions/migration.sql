-- AlterTable
ALTER TABLE "users" ADD COLUMN     "can_create_parties" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "can_download" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "can_manage_users" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "can_upload" BOOLEAN NOT NULL DEFAULT false;

