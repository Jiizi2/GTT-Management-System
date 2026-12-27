import { Module } from "@nestjs/common";
import { PricingCalculationsController } from "./pricing-calculations.controller";
import { PricingCalculationsService } from "./pricing-calculations.service";

@Module({
  controllers: [PricingCalculationsController],
  providers: [PricingCalculationsService],
})
export class PricingCalculationsModule {}
