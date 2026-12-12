/*
  Warnings:

  - You are about to drop the column `seatsAvailable` on the `Event` table. All the data in the column will be lost.
  - You are about to drop the column `ticketPrice` on the `Event` table. All the data in the column will be lost.
  - Added the required column `seatTierId` to the `Booking` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tierName` to the `Booking` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "TierName" AS ENUM ('SILVER', 'GOLD', 'DIAMOND');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "seatTierId" TEXT NOT NULL,
ADD COLUMN     "tierName" "TierName" NOT NULL;

-- AlterTable
ALTER TABLE "Event" DROP COLUMN "seatsAvailable",
DROP COLUMN "ticketPrice";

-- CreateTable
CREATE TABLE "SeatTier" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" "TierName" NOT NULL,
    "price" DECIMAL(65,30) NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeatTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeatTier_eventId_idx" ON "SeatTier"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatTier_eventId_name_key" ON "SeatTier"("eventId", "name");

-- CreateIndex
CREATE INDEX "Booking_seatTierId_idx" ON "Booking"("seatTierId");

-- AddForeignKey
ALTER TABLE "SeatTier" ADD CONSTRAINT "SeatTier_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_seatTierId_fkey" FOREIGN KEY ("seatTierId") REFERENCES "SeatTier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
