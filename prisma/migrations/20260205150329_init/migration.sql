-- CreateEnum
CREATE TYPE "VesselType" AS ENUM ('TANK', 'BARREL', 'BIN', 'ROOM', 'OTHER');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('FILL_INITIAL', 'TRANSFER', 'BLEND', 'BOTTLING', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "StockAdjustmentMode" AS ENUM ('SET_ABSOLUTE', 'DELTA');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sector" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vessel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "VesselType" NOT NULL,
    "capacityLiters" DECIMAL(65,30),
    "currentLotId" TEXT,
    "currentLiters" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sectorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vessel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wine_lot" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT,
    "vintage" INTEGER,
    "varietal" TEXT,
    "notes" TEXT,
    "isComposite" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wine_lot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wine_lot_component" (
    "id" TEXT NOT NULL,
    "parentLotId" TEXT NOT NULL,
    "childLotId" TEXT NOT NULL,
    "liters" DECIMAL(65,30) NOT NULL,
    "movementId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wine_lot_component_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movement" (
    "id" TEXT NOT NULL,
    "type" "MovementType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movement_line" (
    "id" TEXT NOT NULL,
    "movementId" TEXT NOT NULL,
    "liters" DECIMAL(65,30) NOT NULL,
    "fromVesselId" TEXT,
    "toVesselId" TEXT,
    "lotId" TEXT NOT NULL,
    "finishedGoodBatchId" TEXT,

    CONSTRAINT "movement_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finished_good" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mlPerBottle" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finished_good_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finished_good_batch" (
    "id" TEXT NOT NULL,
    "finishedGoodId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "bottledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bottles" INTEGER NOT NULL,
    "boxes" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finished_good_batch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finished_good_stock" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "bottlesAvailable" INTEGER NOT NULL,
    "boxesAvailable" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finished_good_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockAdjustment" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "batchId" TEXT NOT NULL,
    "userId" TEXT,
    "mode" "StockAdjustmentMode" NOT NULL,
    "prevBottles" INTEGER NOT NULL,
    "newBottles" INTEGER NOT NULL,
    "deltaBottles" INTEGER NOT NULL,
    "prevBoxes" INTEGER,
    "newBoxes" INTEGER,
    "deltaBoxes" INTEGER,
    "reason" TEXT,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "sector_code_key" ON "sector"("code");

-- CreateIndex
CREATE INDEX "sector_name_idx" ON "sector"("name");

-- CreateIndex
CREATE UNIQUE INDEX "vessel_code_key" ON "vessel"("code");

-- CreateIndex
CREATE INDEX "vessel_type_idx" ON "vessel"("type");

-- CreateIndex
CREATE INDEX "vessel_sectorId_idx" ON "vessel"("sectorId");

-- CreateIndex
CREATE INDEX "vessel_currentLotId_idx" ON "vessel"("currentLotId");

-- CreateIndex
CREATE UNIQUE INDEX "wine_lot_code_key" ON "wine_lot"("code");

-- CreateIndex
CREATE INDEX "wine_lot_vintage_idx" ON "wine_lot"("vintage");

-- CreateIndex
CREATE INDEX "wine_lot_component_parentLotId_idx" ON "wine_lot_component"("parentLotId");

-- CreateIndex
CREATE INDEX "wine_lot_component_childLotId_idx" ON "wine_lot_component"("childLotId");

-- CreateIndex
CREATE INDEX "wine_lot_component_movementId_idx" ON "wine_lot_component"("movementId");

-- CreateIndex
CREATE INDEX "movement_type_idx" ON "movement"("type");

-- CreateIndex
CREATE INDEX "movement_occurredAt_idx" ON "movement"("occurredAt");

-- CreateIndex
CREATE INDEX "movement_line_movementId_idx" ON "movement_line"("movementId");

-- CreateIndex
CREATE INDEX "movement_line_lotId_idx" ON "movement_line"("lotId");

-- CreateIndex
CREATE INDEX "movement_line_fromVesselId_idx" ON "movement_line"("fromVesselId");

-- CreateIndex
CREATE INDEX "movement_line_toVesselId_idx" ON "movement_line"("toVesselId");

-- CreateIndex
CREATE INDEX "movement_line_finishedGoodBatchId_idx" ON "movement_line"("finishedGoodBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "finished_good_sku_key" ON "finished_good"("sku");

-- CreateIndex
CREATE INDEX "finished_good_name_idx" ON "finished_good"("name");

-- CreateIndex
CREATE UNIQUE INDEX "finished_good_batch_code_key" ON "finished_good_batch"("code");

-- CreateIndex
CREATE INDEX "finished_good_batch_finishedGoodId_idx" ON "finished_good_batch"("finishedGoodId");

-- CreateIndex
CREATE INDEX "finished_good_batch_bottledAt_idx" ON "finished_good_batch"("bottledAt");

-- CreateIndex
CREATE UNIQUE INDEX "finished_good_stock_batchId_key" ON "finished_good_stock"("batchId");

-- CreateIndex
CREATE INDEX "StockAdjustment_batchId_idx" ON "StockAdjustment"("batchId");

-- CreateIndex
CREATE INDEX "StockAdjustment_createdAt_idx" ON "StockAdjustment"("createdAt");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vessel" ADD CONSTRAINT "vessel_currentLotId_fkey" FOREIGN KEY ("currentLotId") REFERENCES "wine_lot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vessel" ADD CONSTRAINT "vessel_sectorId_fkey" FOREIGN KEY ("sectorId") REFERENCES "sector"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wine_lot_component" ADD CONSTRAINT "wine_lot_component_parentLotId_fkey" FOREIGN KEY ("parentLotId") REFERENCES "wine_lot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wine_lot_component" ADD CONSTRAINT "wine_lot_component_childLotId_fkey" FOREIGN KEY ("childLotId") REFERENCES "wine_lot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wine_lot_component" ADD CONSTRAINT "wine_lot_component_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "movement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_line" ADD CONSTRAINT "movement_line_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "movement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_line" ADD CONSTRAINT "movement_line_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "wine_lot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_line" ADD CONSTRAINT "movement_line_fromVesselId_fkey" FOREIGN KEY ("fromVesselId") REFERENCES "vessel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_line" ADD CONSTRAINT "movement_line_toVesselId_fkey" FOREIGN KEY ("toVesselId") REFERENCES "vessel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movement_line" ADD CONSTRAINT "movement_line_finishedGoodBatchId_fkey" FOREIGN KEY ("finishedGoodBatchId") REFERENCES "finished_good_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_good_batch" ADD CONSTRAINT "finished_good_batch_finishedGoodId_fkey" FOREIGN KEY ("finishedGoodId") REFERENCES "finished_good"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finished_good_stock" ADD CONSTRAINT "finished_good_stock_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "finished_good_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "finished_good_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
