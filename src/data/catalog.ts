export type FragranceFormat = 'edp' | 'extrait' | 'attar' | 'gift-box'
export type FragranceCategory = 'him' | 'her' | 'attar'

export interface CatalogProduct {
  id: string
  title: string
  format: FragranceFormat
  concentrationTag: string
  notes: string
  priceInr: number
  mrpInr: number
  categories: readonly FragranceCategory[]
  inStock: boolean
}

export const CATALOG_PRODUCTS: readonly CatalogProduct[] = [
  {
    id: 'sovereign-oud',
    title: 'Sovereign Oud',
    format: 'extrait',
    concentrationTag: '30% EXTRAIT · 100ML',
    notes: 'Saffron · Agarwood · Amber',
    priceInr: 899,
    mrpInr: 1599,
    categories: ['him'],
    inStock: true,
  },
  {
    id: 'velvet-rose-noir',
    title: 'Velvet Rose Noir',
    format: 'edp',
    concentrationTag: '25% EDP · 100ML',
    notes: 'Black Plum · Damask Rose · Musk',
    priceInr: 799,
    mrpInr: 1499,
    categories: ['her'],
    inStock: true,
  },
  {
    id: 'coastal-neroli',
    title: 'Coastal Neroli',
    format: 'edp',
    concentrationTag: '25% EDP · 100ML',
    notes: 'Bergamot · Sea Salt · Cedar',
    priceInr: 749,
    mrpInr: 1399,
    categories: ['him'],
    inStock: true,
  },
  {
    id: 'royal-saffron-attar-ed',
    title: 'Royal Saffron Attar',
    format: 'attar',
    concentrationTag: '100% OIL · 12ML',
    notes: 'Kashmiri Saffron · Sandalwood',
    priceInr: 599,
    mrpInr: 999,
    categories: ['attar', 'her'],
    inStock: true,
  },
  {
    id: 'rollon-royal-saffron',
    title: 'Royal Saffron Attar (Roll-On)',
    format: 'attar',
    concentrationTag: '6ML / 12ML · PURE OIL',
    notes: 'Kashmiri Saffron · Sandalwood',
    priceInr: 399,
    mrpInr: 699,
    categories: ['attar'],
    inStock: true,
  },
  {
    id: 'rollon-smoked-oud',
    title: 'Kannauj Smoked Oud',
    format: 'attar',
    concentrationTag: '6ML / 12ML · PURE OIL',
    notes: 'Aged Agarwood · Vetiver',
    priceInr: 449,
    mrpInr: 799,
    categories: ['attar'],
    inStock: true,
  },
  {
    id: 'rollon-gulab-damask',
    title: 'Gulab Damask Oil',
    format: 'attar',
    concentrationTag: '6ML / 12ML · PURE OIL',
    notes: 'Damask Rose · White Musk',
    priceInr: 349,
    mrpInr: 599,
    categories: ['attar'],
    inStock: true,
  },
  {
    id: 'rollon-amber-resin',
    title: 'Amber Resin Attar',
    format: 'attar',
    concentrationTag: '6ML / 12ML · PURE OIL',
    notes: 'Warm Amber · Vanilla Bean',
    priceInr: 379,
    mrpInr: 649,
    categories: ['attar'],
    inStock: true,
  },
  {
    id: 'signature-duo-box',
    title: 'The Signature Duo Box',
    format: 'gift-box',
    concentrationTag: '2 × 100ML · GIFT BOXED',
    notes: 'Sovereign Oud + Velvet Rose Noir',
    priceInr: 1399,
    mrpInr: 1899,
    categories: ['him', 'her'],
    inStock: true,
  },
]

export const OLFACTORY_NOTES = [
  { id: 'oud-woods', title: 'Oud & Woods', count: 14 },
  { id: 'vanilla-amber', title: 'Vanilla & Amber', count: 11 },
  { id: 'damask-rose', title: 'Damask Rose', count: 9 },
  { id: 'spiced-saffron', title: 'Spiced Saffron', count: 8 },
] as const
