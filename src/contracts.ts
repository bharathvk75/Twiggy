import { z } from 'zod'

export class Failure extends Error {
  code: string
  status: number
  constructor(code: string, message: string, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

export const centres = {
  Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567]
} as const
export const diet = z.enum(['veg','jain','eggetarian','nonveg'])
export const allergens = z.array(z.enum(['peanut','tree_nut','dairy','soy','gluten','egg','shellfish'])).max(7)
export const profileFields = {
  city: z.enum(Object.keys(centres) as [keyof typeof centres, ...(keyof typeof centres)[]]),
  diet, allergens, budget: z.int().min(1).max(100000),
  address: z.string().trim().min(3).max(180).optional(),
  lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional()
}
export type Profile = {city:string,diet:z.infer<typeof diet>,allergens:string[],budget:number,address:string,lat:number,lng:number}

const rid = z.string().regex(/^R\d{3}$/)
const did = z.string().regex(/^D\d{4}$/)
const handle = z.string().min(1).max(128)
const word = z.string().trim().min(1).max(100)
const quantity = z.int().min(0).max(50)
const n = z.int().nonnegative()
const dishFields = {
  id: did, restaurant_id: rid, name:z.string(), veg_type:z.enum(['veg','egg','nonveg']),
  jain_friendly:z.boolean(), spice_level:n, allergens:z.array(z.string()), price:n, prep_minutes:n,
  rating:z.number(), eta_minutes:n
}
const dish = z.strictObject(dishFields)
const restaurant = z.strictObject({
  id:rid, name:z.string(), city:z.string(), cuisine:z.string(), description:z.string(),
  lat:z.number(), lng:z.number(), rating:z.number(), open_hours:z.string(), is_open:z.boolean(),
  price_band:n, eta_minutes:n, min_price:n
})
const cart = z.strictObject({
  items:z.array(z.strictObject({...dishFields,quantity})), total:n, version:n,
  eta_minutes:n, issues:z.array(z.string())
})
const order = z.strictObject({order_id:handle, status:z.string(), cart, created_at:n})
const preview = z.strictObject({cart,confirmation_id:handle,expires_at:n,requires_second_yes:z.boolean()})
export type Dish = z.infer<typeof dish>
export type Restaurant = z.infer<typeof restaurant>
export type Cart = z.infer<typeof cart>
export type Order = z.infer<typeof order>
export type Preview = z.infer<typeof preview>

export const inputs = {
  search_restaurants:z.strictObject({
    cuisine:word.optional(), veg:z.boolean().optional(), max_price:n.optional(),
    min_rating:z.number().min(0).max(5).optional(), max_eta_minutes:n.optional(),
    query:word.optional(), min_spice:n.max(5).optional(), diet:diet.optional(),
    exclude_allergens:allergens.optional()
  }),
  get_menu:z.strictObject({restaurant_id:rid}),
  add_to_cart:z.strictObject({
    dish_id:did, quantity:quantity.optional(), mode:z.enum(['add','set','swap']).optional(),
    replace_dish_id:did.optional(), expected_version:n.optional()
  }),
  view_cart:z.strictObject({}),
  preview_order:z.strictObject({}),
  place_order:z.strictObject({confirmation_id:handle, confirmed:z.literal(true).optional()}),
  track_order:z.strictObject({order_id:handle}),
  cancel_order:z.strictObject({order_id:handle})
}
export type ToolName = keyof typeof inputs
export const outputs = {
  search_restaurants:z.strictObject({restaurants:z.array(restaurant)}),
  get_menu:z.strictObject({restaurant,dishes:z.array(dish)}),
  add_to_cart:z.strictObject({cart}),
  view_cart:z.strictObject({cart}),
  preview_order:preview,
  place_order:z.strictObject({order:order.optional(), needs_second_yes:z.literal(true).optional(),confirmation_id:handle.optional()})
    .refine(x=>Boolean(x.order)!==Boolean(x.needs_second_yes)),
  track_order:z.strictObject({order}),
  cancel_order:z.strictObject({order})
}
export type ToolResult = {restaurants:Restaurant[]}|{restaurant:Restaurant,dishes:Dish[]}|{cart:Cart}|Preview|{order:Order}|{needs_second_yes:true,confirmation_id:string}
export type CallTool = (name:ToolName,args:Record<string,unknown>)=>Promise<ToolResult>
export type Reply = {
  text:string,kind:'ask'|'refuse'|'preview'|'confirm_again'|'order'|'cart'|'options'|'error',
  cart?:Cart,order?:Order,preview?:Preview,options?:Dish[]
}
export function validate<T>(schema:z.ZodType<T>, value:unknown): T {
  const result=schema.safeParse(value)
  if(!result.success) throw new Failure('INVALID_INPUT','Check the supplied fields: '+result.error.issues.map(i=>i.path.join('.')||'body').join(', ').slice(0,130))
  return result.data
}
