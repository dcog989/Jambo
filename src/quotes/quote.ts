import type { QuoteSource } from "../model/types";

export interface Quote {
  id: string;
  source: QuoteSource;
  text: string;
  attribution: string;
  note?: string;
}
