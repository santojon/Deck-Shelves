export declare function shippedCatalog(
  language: string,
  read: (language: string) => Readonly<Record<string, string>>,
): string;
export declare function variantCatalogs(): { name: string };
