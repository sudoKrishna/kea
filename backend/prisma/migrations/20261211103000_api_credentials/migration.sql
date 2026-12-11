CREATE TABLE "api_credentials" (
  "name" TEXT NOT NULL,
  "secret_hash" TEXT NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "api_credentials_pkey" PRIMARY KEY ("name")
);
