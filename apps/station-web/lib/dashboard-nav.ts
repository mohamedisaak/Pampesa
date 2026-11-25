export type StationNavItem = {
  id: string;
  name: string;
  station_code: string;
};

export type DashboardNavContext = {
  orgId?: string;
  orgName?: string;
  stationId?: string;
  stationName?: string;
  stationCode?: string;
  stations?: StationNavItem[];
  /** Active org memberships for the signed-in user (for org picker vs single-business UX). */
  orgMembershipCount?: number;
};

export type NavIcon =
  | "dashboard"
  | "sales"
  | "book"
  | "customers"
  | "suppliers"
  | "expenses"
  | "shifts"
  | "tanks"
  | "machines"
  | "nozzles"
  | "products"
  | "categories"
  | "purchases"
  | "pnl"
  | "reports"
  | "team"
  | "roles"
  | "subscription"
  | "settings"
  | "manual"
  | "help";

export type NavLink = {
  href: string;
  label: string;
  icon: NavIcon;
  exact?: boolean;
  description?: string;
};

export type NavSection = {
  id: string;
  title?: string;
  links: NavLink[];
};

export function stationBase(orgId: string, stationId: string) {
  return `/dashboard/org/${orgId}/stations/${stationId}`;
}

export function orgBase(orgId: string) {
  return `/dashboard/org/${orgId}`;
}

function buildOrgBusinessSection(orgId: string): NavSection {
  const base = orgBase(orgId);
  return {
    id: "business",
    title: "Business",
    links: [
      { href: `${base}/team`, label: "Team", icon: "team" },
      { href: `${base}/roles`, label: "Roles", icon: "roles" },
      { href: `${base}/subscription`, label: "Subscription", icon: "subscription" },
      { href: `${base}/settings`, label: "Settings", icon: "settings" },
      { href: `${base}/manual`, label: "User manual", icon: "manual" },
      { href: `${base}/help`, label: "Help", icon: "help" },
    ],
  };
}

export function buildDashboardNav(ctx: DashboardNavContext): NavSection[] {
  if (!ctx.orgId || !ctx.stationId) {
    const links: NavLink[] = [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard", exact: true },
    ];
    if (ctx.orgId) {
      links.push({
        href: `/dashboard/org/${ctx.orgId}`,
        label: ctx.orgName ?? "Organisation",
        icon: "team",
        exact: true,
      });
      for (const station of ctx.stations ?? []) {
        links.push({
          href: `${stationBase(ctx.orgId, station.id)}`,
          label: station.name,
          icon: "tanks",
          description: station.station_code,
        });
      }
      return [{ id: "home", links }, buildOrgBusinessSection(ctx.orgId)];
    }
    return [{ id: "home", links }];
  }

  const base = stationBase(ctx.orgId, ctx.stationId);
  return [
    {
      id: "home",
      links: [{ href: base, label: "Dashboard", icon: "dashboard", exact: true }],
    },
    {
      id: "daily",
      title: "Daily work",
      links: [
        { href: `${base}/sales`, label: "Sales Recorded", icon: "sales" },
        { href: `${base}/daybook`, label: "Day book", icon: "book" },
        { href: `${base}/credit`, label: "Customers", icon: "customers" },
        { href: `${base}/suppliers`, label: "Suppliers", icon: "suppliers" },
        { href: `${base}/expenses`, label: "Expenses", icon: "expenses" },
        { href: `${base}/shifts`, label: "Shifts", icon: "shifts" },
        { href: `${base}/profit`, label: "Profit", icon: "pnl" },
        { href: `${base}/reports`, label: "Reports", icon: "reports" },
      ],
    },
    {
      id: "inventory",
      title: "Inventory",
      links: [
        { href: `${base}/tanks`, label: "Tanks", icon: "tanks" },
        { href: `${base}/machines`, label: "Machines", icon: "machines" },
        { href: `${base}/nozzles`, label: "Nozzles", icon: "nozzles" },
        { href: `${base}/products`, label: "Products", icon: "products" },
        { href: `${base}/categories`, label: "Categories", icon: "categories" },
        { href: `${base}/purchases`, label: "Purchases", icon: "purchases" },
      ],
    },
  ];
}
