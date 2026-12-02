-- AlterTable
ALTER TABLE "users" ADD COLUMN     "share_activity" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "show_activity" (
    "user_id" TEXT NOT NULL,
    "show_name" TEXT NOT NULL,
    "episode_key" TEXT NOT NULL,
    "last_watched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "show_activity_pkey" PRIMARY KEY ("user_id","show_name")
);

-- CreateTable
CREATE TABLE "watchlist_items" (
    "user_id" TEXT NOT NULL,
    "show_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlist_items_pkey" PRIMARY KEY ("user_id","show_name")
);

-- CreateTable
CREATE TABLE "recommendations" (
    "user_id" TEXT NOT NULL,
    "show_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recommendations_pkey" PRIMARY KEY ("user_id","show_name")
);

-- CreateTable
CREATE TABLE "show_categories" (
    "show_name" TEXT NOT NULL,
    "category" TEXT NOT NULL,

    CONSTRAINT "show_categories_pkey" PRIMARY KEY ("show_name","category")
);

-- CreateIndex
CREATE INDEX "show_activity_show_name_last_watched_at_idx" ON "show_activity"("show_name", "last_watched_at");

-- CreateIndex
CREATE INDEX "show_activity_user_id_last_watched_at_idx" ON "show_activity"("user_id", "last_watched_at");

-- CreateIndex
CREATE INDEX "recommendations_show_name_idx" ON "recommendations"("show_name");

-- CreateIndex
CREATE INDEX "show_categories_category_idx" ON "show_categories"("category");

-- AddForeignKey
ALTER TABLE "show_activity" ADD CONSTRAINT "show_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: what people are part-way through today counts as watched.
INSERT INTO "show_activity" ("user_id", "show_name", "episode_key", "last_watched_at")
SELECT DISTINCT ON ("user_id", split_part("episode_key", '/', 1))
       "user_id", split_part("episode_key", '/', 1), "episode_key", "updated_at"
FROM "watch_progress"
WHERE split_part("episode_key", '/', 1) <> ''
ORDER BY "user_id", split_part("episode_key", '/', 1), "updated_at" DESC
ON CONFLICT DO NOTHING;
