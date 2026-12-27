export type PurchaseProduct = {
  id: string;
  name: string;
  amount: number;
  unit: string;
};

export type PurchaseItem = PurchaseProduct & { checked: boolean };

export type PurchaseList = {
  id: string;
  name: string;
  createdAt: string;
  items: PurchaseItem[];
  products?: PurchaseProduct[];
};
