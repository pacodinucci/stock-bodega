ALTER TABLE "vessel"
  ADD CONSTRAINT "vessel_currentLiters_nonneg"
  CHECK ("currentLiters" >= 0);

ALTER TABLE "vessel"
  ADD CONSTRAINT "vessel_capacityLiters_nonneg"
  CHECK ("capacityLiters" IS NULL OR "capacityLiters" >= 0);

ALTER TABLE "movement_line"
  ADD CONSTRAINT "movement_line_liters_pos"
  CHECK ("liters" > 0);

ALTER TABLE "finished_good_stock"
  ADD CONSTRAINT "fg_stock_bottles_nonneg"
  CHECK ("bottlesAvailable" >= 0);

ALTER TABLE "finished_good_stock"
  ADD CONSTRAINT "fg_stock_boxes_nonneg"
  CHECK ("boxesAvailable" IS NULL OR "boxesAvailable" >= 0);
