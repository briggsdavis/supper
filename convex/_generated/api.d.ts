/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as alerts from "../alerts.js";
import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as categories from "../categories.js";
import type * as categoryFilters from "../categoryFilters.js";
import type * as comments from "../comments.js";
import type * as crons from "../crons.js";
import type * as email from "../email.js";
import type * as emailCopy from "../emailCopy.js";
import type * as emailDesign from "../emailDesign.js";
import type * as emailDesigns from "../emailDesigns.js";
import type * as emailFields from "../emailFields.js";
import type * as emailLayouts from "../emailLayouts.js";
import type * as emailTemplate from "../emailTemplate.js";
import type * as events from "../events.js";
import type * as homepage from "../homepage.js";
import type * as howItWorks from "../howItWorks.js";
import type * as howItWorksDefaults from "../howItWorksDefaults.js";
import type * as http from "../http.js";
import type * as imports from "../imports.js";
import type * as lib from "../lib.js";
import type * as limits from "../limits.js";
import type * as masters from "../masters.js";
import type * as media from "../media.js";
import type * as orders from "../orders.js";
import type * as promotions from "../promotions.js";
import type * as recipes from "../recipes.js";
import type * as seo from "../seo.js";
import type * as signInEmail from "../signInEmail.js";
import type * as square from "../square.js";
import type * as suggestions from "../suggestions.js";
import type * as tickets from "../tickets.js";
import type * as titles from "../titles.js";
import type * as users from "../users.js";
import type * as waitlist from "../waitlist.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  alerts: typeof alerts;
  analytics: typeof analytics;
  auth: typeof auth;
  categories: typeof categories;
  categoryFilters: typeof categoryFilters;
  comments: typeof comments;
  crons: typeof crons;
  email: typeof email;
  emailCopy: typeof emailCopy;
  emailDesign: typeof emailDesign;
  emailDesigns: typeof emailDesigns;
  emailFields: typeof emailFields;
  emailLayouts: typeof emailLayouts;
  emailTemplate: typeof emailTemplate;
  events: typeof events;
  homepage: typeof homepage;
  howItWorks: typeof howItWorks;
  howItWorksDefaults: typeof howItWorksDefaults;
  http: typeof http;
  imports: typeof imports;
  lib: typeof lib;
  limits: typeof limits;
  masters: typeof masters;
  media: typeof media;
  orders: typeof orders;
  promotions: typeof promotions;
  recipes: typeof recipes;
  seo: typeof seo;
  signInEmail: typeof signInEmail;
  square: typeof square;
  suggestions: typeof suggestions;
  tickets: typeof tickets;
  titles: typeof titles;
  users: typeof users;
  waitlist: typeof waitlist;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authEmail: import("@convex-dev/auth/components/email/_generated/component.js").ComponentApi<"authEmail">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
