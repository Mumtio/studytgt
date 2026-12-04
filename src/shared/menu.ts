/**
 * Snowfall Lodge, page 09: the food and drink catalogue.
 *
 * Page 09's own words set the rules this file keeps: the items are
 * "optional visual refreshments; never require payment, cooking or
 * ordering to study", and the interaction "changes the prop at the
 * occupied seat only. Use one drink and one snack maximum per seat...
 * do not introduce hunger, money or countdown mechanics".
 *
 * So there is no price, no stock, no timer and no inventory here. A
 * tray is two ids, both optional, and the only thing either one does is
 * put a modelled object on the surface in front of a seat.
 *
 * Every HEX is page 09's, verbatim, including the two it names outside
 * the per-item column: the dish base #F5EFE2 and the dark edge #283440,
 * and the berry pie's golden crust #C09B72.
 */
export type MenuKind = 'drink' | 'snack';
export type MenuItem = {
  /** Page 09's own asset id. */
  id: string;
  name: string;
  kind: MenuKind;
  /** The food or liquid colour page 09 gives the item. */
  hex: string;
  /**
   * Whether it carries A06's steam. Page 09: "Hot drinks use a steam
   * emitter... dry snacks never emit steam." Every drink in this
   * catalogue is served hot, and of the five snacks only the soup is
   * not dry.
   */
  steam: boolean;
  /** One line for the picker, off page 09's shape column. */
  note: string;
};
/** Page 09's dish colours, which are shared by every serving. */
export const DISH_BASE = '#f5efe2';
export const DISH_EDGE = '#283440';
export const MENU: MenuItem[] = [
  { id: 'M01', name: 'Hot chocolate', kind: 'drink', hex: '#805149', steam: true,
    note: 'Cream mug, marshmallows, chocolate dust.' },
  { id: 'M02', name: 'Spiced cider', kind: 'drink', hex: '#b97841', steam: true,
    note: 'Amber cider, cinnamon stick, orange slice.' },
  { id: 'M03', name: 'Ginger tea', kind: 'drink', hex: '#d1a95f', steam: true,
    note: 'Pale amber tea with a ginger coin.' },
  { id: 'M04', name: 'Coffee', kind: 'drink', hex: '#44332a', steam: true,
    note: 'Dark coffee in a cream enamel mug.' },
  { id: 'M05', name: 'Warm milk', kind: 'drink', hex: '#f5efe2', steam: true,
    note: 'Creamy fill with cinnamon flecks.' },
  { id: 'M06', name: 'Cinnamon roll', kind: 'snack', hex: '#bf8550', steam: false,
    note: 'Spiral bun, white glaze, cream plate.' },
  { id: 'M07', name: 'Gingerbread', kind: 'snack', hex: '#9b6648', steam: false,
    note: 'A small star biscuit with pale icing.' },
  { id: 'M08', name: 'Berry pie', kind: 'snack', hex: '#a83f4f', steam: false,
    note: 'Red filling at the lattice, golden crust.' },
  { id: 'M09', name: 'Soup', kind: 'snack', hex: '#c89869', steam: true,
    note: 'Cream bowl, orange broth, two herb leaves.' },
  { id: 'M10', name: 'Grilled cheese', kind: 'snack', hex: '#d9b56b', steam: false,
    note: 'Toasted triangle with a melted edge.' },
];
/** Page 09, M08: "golden crust #C09B72". */
export const PIE_CRUST = '#c09b72';
export const MENU_BY_ID: Record<string, MenuItem> = Object.fromEntries(
  MENU.map((i) => [i.id, i])
);
/**
 * What a seat is carrying: one drink id and one snack id, either or both
 * empty. Stored and sent as one short string so presence stays one JSON
 * object with two more characters in it, not a nested record.
 *
 * The wire form is `drink + "|" + snack`, so "M01|M06", "M01|", "|M06"
 * and "" are all valid and all mean exactly what they look like.
 */
export type Tray = { drink: string; snack: string };
export const EMPTY_TRAY: Tray = { drink: '', snack: '' };
export function parseTray(raw: unknown): Tray {
  if (typeof raw !== 'string' || raw === '') return { ...EMPTY_TRAY };
  const [d = '', s = ''] = raw.split('|');
  const drink = MENU_BY_ID[d]?.kind === 'drink' ? d : '';
  const snack = MENU_BY_ID[s]?.kind === 'snack' ? s : '';
  return { drink, snack };
}
export function formatTray(t: Tray): string {
  return t.drink === '' && t.snack === '' ? '' : `${t.drink}|${t.snack}`;
}
