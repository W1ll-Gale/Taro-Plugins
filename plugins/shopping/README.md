# Shopping List (`org.taro.shopping`)

Official 100% offline, zero-network collaborative shopping list plugin for Taro.

## Features

- **Smart quick-add**: type natural items such as `2L semi-skimmed milk £1.45 @Tesco (green carton)` or `x3 avocados @Aldi` to parse quantities, units, prices, shops, and short notes automatically.
- **Offline auto-aisles & custom walk order**: categorises groceries using a built-in British and international dictionary plus workspace-learned item memory. Reorder aisles to match how you walk round your local supermarket, or add custom aisles.
- **Multi-shop filters**: tag items with `@shop` and filter the list by shop (`All`, `Any shop`, or a specific shop).
- **Conflict-safe live sync**: each item is stored under its own key in the encrypted Yjs document, so two people shopping together can tick off different items at the same time without overwriting each other.
- **Prices & trip budget**: optional per-item prices, remembered last price for repeat buys, live in-trolley vs remaining totals, and an optional trip budget bar.
- **Mobile Shop mode**: distraction-free check-off mode with large tap targets, collapsed `"In trolley"` drawer, `"Out of stock"` flags (preserved when finishing a trip), and a sticky `"Finish trip"` footer.
- **Workspace-shared Staples & Bundles**: star any item as a staple or save reusable bundles (such as `"Weekly basics"` or `"Taco night"`) shared across every Shopping List in the workspace, with automatic quantity merging when re-adding items already on the list.
- **Trip History**: finishing a trip archives checked items with date, shop, and total spent, with one-tap `"Buy again"` for individual items or a whole trip.
- **Live Board embed & Home widget**: embed a live interactive Shopping List card on any Board, or quick-add and tick off items directly from Home.

## Permissions

- `workspace:tree`: find and open Shopping List items in the workspace (for the Home widget and commands).
- `storage:workspace`: share Staples, Bundles, Shop tags, aisle walk order, and learned aisle/price memory across lists in the workspace.

No network permissions or secrets are requested. All data stays encrypted inside your Taro workspace.
