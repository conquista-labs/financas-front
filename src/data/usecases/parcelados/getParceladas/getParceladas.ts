import { type HttpClient, HttpStatusCode } from "@/data/protocols";
import { InvalidCredentialsError, UnexpectedError } from "@/domain/errors";
import type {
  GetParceladasModel,
  GetParceladasParams,
  GetParceladasUseCase,
} from "@/domain/usecases";

export class GetParceladas implements GetParceladasUseCase {
  constructor(
    private readonly url: string,
    private readonly httpClient: HttpClient,
  ) {}

  async get(params?: GetParceladasParams): Promise<GetParceladasModel> {
    const httpResponse = await this.httpClient.request<GetParceladasModel>({
      url: this.url,
      method: "get",
      params,
    });

    switch (httpResponse.statusCode) {
      case HttpStatusCode.ok:
        return httpResponse.body;
      case HttpStatusCode.unauthorized:
        throw new InvalidCredentialsError();
      default:
        throw new UnexpectedError();
    }
  }
}
