export interface TrendyolProductImage {
  url: string;
}

export interface TrendyolProductAttribute {
  attributeId: number;
  attributeValueId?: number;
  customAttributeValue?: string;
}

export interface TrendyolProductPublishMetadata {
  productMainId: string;
  brandId: number;
  categoryId: number;
  vatRate: number;
  images: TrendyolProductImage[];
}

export interface TrendyolVariantPublishMetadata {
  listPrice: number;
  attributes: TrendyolProductAttribute[];
}

export interface TrendyolProductV2Payload {
  items: Array<{
    barcode: string;
    title: string;
    productMainId: string;
    brandId: number;
    categoryId: number;
    quantity: number;
    description: string;
    listPrice: number;
    salePrice: number;
    images: TrendyolProductImage[];
    vatRate: number;
    attributes: TrendyolProductAttribute[];
  }>;
}

export interface TrendyolProductBatchItem {
  requestItem?: {
    barcode?: string;
    [key: string]: unknown;
  };
  status: string;
  failureReasons?: string[];
}

export interface TrendyolProductBatchResult {
  batchRequestId: string;
  items: TrendyolProductBatchItem[];
  itemCount?: number;
  failedItemCount?: number;
  batchRequestType?: string;
}
