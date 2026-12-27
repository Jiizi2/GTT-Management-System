import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Res,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ApiErrorResponseDto } from "../http/api-error-response.dto";
import {
  CreatePricingWorksheetDto,
  PricingWorksheetResponseDto,
  UpdatePricingWorksheetDto,
} from "./dto/pricing-worksheet.dto";
import { PricingCalculationsService } from "./pricing-calculations.service";

type ResponseLike = {
  setHeader: (name: string, value: string | readonly string[]) => void;
};

@ApiTags("Pricing Calculations")
@ApiBearerAuth("access-token")
@ApiCookieAuth("auth-cookie")
@ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
@Controller("pricing-calculations")
export class PricingCalculationsController {
  constructor(
    @Inject(PricingCalculationsService)
    private readonly pricingCalculationsService: PricingCalculationsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "List pricing worksheets",
    description: "Mengembalikan seluruh worksheet kalkulasi harga paket internal.",
  })
  @ApiOkResponse({
    description: "Daftar worksheet kalkulasi berhasil dibaca.",
    type: PricingWorksheetResponseDto,
    isArray: true,
  })
  listWorksheets(@Res({ passthrough: true }) response: ResponseLike) {
    response.setHeader("Cache-Control", "no-store, private");
    return this.pricingCalculationsService.listWorksheets();
  }

  @Post()
  @ApiOperation({
    summary: "Buat worksheet kalkulasi harga",
    description: "Menyimpan worksheet kalkulasi harga paket baru.",
  })
  @ApiCreatedResponse({
    description: "Worksheet kalkulasi berhasil dibuat.",
    type: PricingWorksheetResponseDto,
  })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  createWorksheet(@Body() payload: CreatePricingWorksheetDto) {
    return this.pricingCalculationsService.createWorksheet(payload);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Update worksheet kalkulasi harga",
    description: "Memperbarui judul, kode, catatan, atau data kalkulasi worksheet.",
  })
  @ApiParam({ name: "id", example: "clpricingworksheet123" })
  @ApiOkResponse({
    description: "Worksheet kalkulasi berhasil diperbarui.",
    type: PricingWorksheetResponseDto,
  })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  updateWorksheet(
    @Param("id") id: string,
    @Body() payload: UpdatePricingWorksheetDto,
  ) {
    return this.pricingCalculationsService.updateWorksheet(id, payload);
  }

  @Delete(":id")
  @ApiOperation({
    summary: "Hapus worksheet kalkulasi harga",
    description: "Menghapus worksheet kalkulasi harga berdasarkan ID.",
  })
  @ApiParam({ name: "id", example: "clpricingworksheet123" })
  @ApiOkResponse({ description: "Worksheet kalkulasi berhasil dihapus." })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  deleteWorksheet(@Param("id") id: string) {
    return this.pricingCalculationsService.deleteWorksheet(id);
  }
}
