import prisma from "../db";
import { badRequest, conflict } from "@/lib/http";

type Args = {
  batchId: string;
  userId?: string | null;
  mode: "SET_ABSOLUTE" | "DELTA";
  newBottles?: number;
  newBoxes?: number | null;
  deltaBottles?: number;
  deltaBoxes?: number | null;
  reason?: string | null;
};

export async function applyStockAdjustment(args: Args) {
  return prisma.$transaction(async (tx) => {
    const stock = await tx.finishedGoodStock.findUnique({
      where: { batchId: args.batchId },
    });
    if (!stock)
      throw badRequest("Stock not found for batchId", {
        batchId: args.batchId,
      });

    const prevBottles = stock.bottlesAvailable;
    const prevBoxes = stock.boxesAvailable;

    let newBottles: number;
    let newBoxes: number | null;

    if (args.mode === "SET_ABSOLUTE") {
      if (args.newBottles === undefined) {
        throw badRequest("newBottles is required for SET_ABSOLUTE");
      }
      newBottles = args.newBottles;
      newBoxes = args.newBoxes === undefined ? prevBoxes : args.newBoxes;
    } else {
      if (args.deltaBottles === undefined) {
        throw badRequest("deltaBottles is required for DELTA");
      }
      newBottles = prevBottles + args.deltaBottles;
      newBoxes =
        args.deltaBoxes === undefined
          ? prevBoxes
          : (prevBoxes ?? 0) + (args.deltaBoxes ?? 0);

      if (newBottles < 0)
        throw conflict("Resulting bottlesAvailable cannot be negative");
      if (newBoxes != null && newBoxes < 0)
        throw conflict("Resulting boxesAvailable cannot be negative");
    }

    const deltaBottles = newBottles - prevBottles;
    const deltaBoxes =
      (newBoxes ?? null) === null && (prevBoxes ?? null) === null
        ? null
        : (newBoxes ?? 0) - (prevBoxes ?? 0);

    const adjustment = await tx.stockAdjustment.create({
      data: {
        batchId: args.batchId,
        userId: args.userId ?? null,
        mode: args.mode,
        prevBottles,
        newBottles,
        deltaBottles,
        prevBoxes,
        newBoxes,
        deltaBoxes,
        reason: args.reason ?? null,
      },
    });

    const updatedStock = await tx.finishedGoodStock.update({
      where: { batchId: args.batchId },
      data: {
        bottlesAvailable: newBottles,
        boxesAvailable: newBoxes,
      },
    });

    return { adjustment, updatedStock };
  });
}
