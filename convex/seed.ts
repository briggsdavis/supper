import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { internalMutation, internalQuery } from "./_generated/server"

const TITLES = [
  {
    slug: "ratatouille-2007",
    experience:
      "Step into a Paris kitchen for the night. A rustic potato leek soup arrives as Linguini panics on the line, and Remy's confit byaldi lands on your plate the moment Anton Ego takes his first bite.",
    name: "Ratatouille",
    kind: "movie" as const,
    year: 2007,
    synopsis:
      "A rat with a gift for cooking teams up with a young garbage boy to chase his dream in the kitchen of a famous Paris restaurant.",
    recipes: [
      {
        slug: "confit-byaldi-ratatouille",
        name: "Confit byaldi",
        course: "Main",
        summary: "The thin-sliced, layered ratatouille Remy serves Anton Ego.",
        videoUrl: "https://www.youtube.com/watch?v=roCX0AfBseQ",
        ingredients: [
          "1 zucchini",
          "1 yellow squash",
          "1 Japanese eggplant",
          "4 Roma tomatoes",
          "1 red bell pepper",
          "1 yellow bell pepper",
          "1 onion",
          "3 cloves garlic",
          "Thyme, olive oil, salt",
        ],
        steps: [
          "Roast and peel the peppers. Cook them down with onion, garlic and tomato into a piperade.",
          "Spread the piperade in a skillet.",
          "Slice the zucchini, squash, eggplant and tomatoes thin and shingle them in a spiral on top.",
          "Drizzle with oil, season, cover with parchment and bake at 275F for about 2 hours.",
          "Stack a neat tower on the plate and spoon over a pepper vinaigrette.",
        ],
      },
      {
        slug: "potato-leek-soup-ratatouille",
        name: "Potato leek soup",
        course: "To start",
        summary: "The simple soup Linguini ruins and Remy saves on his first night.",
        ingredients: [
          "3 leeks, white and light green parts",
          "1 1/2 lb Yukon Gold potatoes",
          "4 tbsp butter",
          "4 cups chicken or vegetable stock",
          "1/2 cup cream",
          "Thyme, bay leaf, salt, pepper",
          "Chives to finish",
        ],
        steps: [
          "Slice and rinse the leeks. Sweat them in butter until soft, not brown.",
          "Add diced potatoes, stock, thyme and bay. Simmer until the potatoes fall apart.",
          "Pull the herbs and blend until smooth.",
          "Stir in the cream, season and finish with chives.",
        ],
      },
    ],
  },
  {
    slug: "the-godfather-1972",
    experience:
      "A long Sunday table in the Corleone style. Antipasti while the wedding plays out, Clemenza's gravy as he teaches Michael to cook for twenty, and cannoli at the very moment you'd expect.",
    name: "The Godfather",
    kind: "movie" as const,
    year: 1972,
    synopsis:
      "The aging head of a crime family hands control of his empire to his reluctant youngest son.",
    recipes: [
      {
        slug: "cannoli-the-godfather",
        name: "Cannoli",
        course: "Dessert",
        summary: "Leave the gun. Take the cannoli.",
        videoUrl: "https://www.youtube.com/watch?v=44fjX-rgJ7s",
        sourceUrl: "https://www.babi.sh/recipes/thegodfathercannolis",
        ingredients: [
          "2 cups flour",
          "2 tbsp sugar",
          "2 tbsp butter",
          "1 egg",
          "1/2 cup Marsala",
          "2 lb whole-milk ricotta, drained",
          "1 cup powdered sugar",
          "Mini chocolate chips, candied orange",
          "Oil for frying",
        ],
        steps: [
          "Make a stiff dough with flour, sugar, butter, egg and Marsala. Rest 1 hour.",
          "Roll very thin, cut rounds and wrap around cannoli tubes.",
          "Fry at 360F until blistered and golden. Cool and slide off the tubes.",
          "Beat the drained ricotta with powdered sugar. Fold in chips and orange.",
          "Pipe into the shells right before serving.",
        ],
      },
      {
        slug: "sunday-gravy-the-godfather",
        name: "Clemenza's Sunday gravy",
        course: "Main",
        summary: "You might have to cook for twenty guys someday.",
        ingredients: [
          "1/4 cup olive oil",
          "4 cloves garlic",
          "1 lb Italian sausage",
          "1 lb meatballs",
          "2 cans San Marzano tomatoes",
          "2 tbsp tomato paste",
          "Splash of red wine",
          "1 tbsp sugar",
          "1 lb spaghetti",
        ],
        steps: [
          "Fry the garlic in oil. Add the tomatoes and tomato paste and make sure it doesn't stick.",
          "Get it to a boil, then shove in the sausage and meatballs.",
          "Add a splash of wine and a little sugar. That's the trick.",
          "Simmer low for at least two hours, stirring now and then.",
          "Toss with spaghetti and serve the meat on the side.",
        ],
      },
    ],
  },
  {
    slug: "pulp-fiction-1994",
    experience:
      "A neon diner booth in Los Angeles. A Big Kahuna burger lands with Jules' famous tasting, and a five dollar shake arrives as Mia and Vincent hit Jack Rabbit Slim's.",
    name: "Pulp Fiction",
    kind: "movie" as const,
    year: 1994,
    synopsis:
      "Two hitmen, a boxer, a gangster's wife and a pair of diner robbers cross paths in four tales of violence and redemption in Los Angeles.",
    recipes: [
      {
        slug: "big-kahuna-burger-pulp-fiction",
        name: "Big Kahuna Burger",
        course: "Main",
        summary: "That is a tasty burger.",
        videoUrl: "https://www.youtube.com/watch?v=OmwE0aJqkdA",
        ingredients: [
          "1 lb ground chuck",
          "4 brioche buns",
          "4 pineapple rings",
          "Teriyaki glaze",
          "Swiss or American cheese",
          "Lettuce, tomato, red onion",
        ],
        steps: [
          "Form loose patties and season well.",
          "Grill the pineapple until charred.",
          "Sear the patties hard, glaze with teriyaki and melt the cheese on top.",
          "Build on toasted buns with pineapple and the fixings.",
        ],
      },
      {
        slug: "five-dollar-shake-pulp-fiction",
        name: "$5 shake",
        course: "Dessert",
        summary: "Jack Rabbit Slim's vanilla shake. Pretty fuckin' good.",
        ingredients: [
          "4 scoops vanilla bean ice cream",
          "1/2 cup cold whole milk",
          "1/2 tsp vanilla extract",
          "Whipped cream",
          "Maraschino cherry",
        ],
        steps: [
          "Chill a tall glass in the freezer.",
          "Blend the ice cream, milk and vanilla until just smooth and still thick.",
          "Pour into the glass and top with whipped cream and a cherry.",
          "Serve with two straws.",
        ],
      },
    ],
  },
  {
    slug: "chef-2014",
    experience:
      "Hit the road with El Jefe. Yuca fries and pressed Cubanos follow the food truck from Miami to LA, with beignets for the New Orleans stop.",
    name: "Chef",
    kind: "movie" as const,
    year: 2014,
    synopsis:
      "After a public meltdown costs him his restaurant job, a chef hits the road with a food truck, his son and his old line cook.",
    recipes: [
      {
        slug: "cubano-chef",
        name: "Cubano",
        course: "Main",
        summary: "The pressed Cuban sandwich Carl sells out of El Jefe from Miami to LA.",
        ingredients: [
          "2 lb pork shoulder",
          "1 cup orange juice, 1/2 cup lime juice",
          "6 cloves garlic, oregano, cumin",
          "Cuban bread or soft hoagie rolls",
          "Sliced ham",
          "Swiss cheese",
          "Dill pickles",
          "Yellow mustard and butter",
        ],
        steps: [
          "Marinate the pork overnight in the citrus, garlic, oregano and cumin mojo.",
          "Roast low at 300F until it pulls apart, about 4 hours. Slice or shred.",
          "Spread mustard on the bread. Layer pork, ham, Swiss and pickles.",
          "Butter the outside and press in a hot pan until the cheese melts and the crust crackles.",
          "Cut on the diagonal and serve hot.",
        ],
      },
    ],
  },
]

// One upcoming dinner per seeded title, so the home page has four films to show.
const DINNERS = [
  {
    title: "ratatouille-2007",
    slug: "ratatouille-2026-12-20",
    startsAt: Date.UTC(2026, 11, 20, 0, 0),
    categories: ["Family", "French"],
    menu: [
      { course: "To start", dish: "Potato leek soup" },
      { course: "Main", dish: "Confit byaldi with pepper vinaigrette" },
      { course: "Dessert", dish: "Creme brulee" },
    ],
  },
  {
    title: "the-godfather-1972",
    slug: "the-godfather-2027-01-10",
    startsAt: Date.UTC(2027, 0, 10, 0, 0),
    categories: ["Classics", "Italian"],
    menu: [
      { course: "To start", dish: "Antipasti" },
      { course: "Main", dish: "Clemenza's Sunday gravy" },
      { course: "Dessert", dish: "Cannoli" },
    ],
  },
  {
    title: "pulp-fiction-1994",
    slug: "pulp-fiction-2027-01-24",
    startsAt: Date.UTC(2027, 0, 25, 0, 0),
    categories: ["Cult classics", "Diner"],
    menu: [
      { course: "Main", dish: "Big Kahuna burger" },
      { course: "Drink", dish: "Five dollar shake" },
    ],
  },
  {
    title: "chef-2014",
    slug: "chef-2027-02-07",
    startsAt: Date.UTC(2027, 1, 8, 0, 0),
    categories: ["Date night", "Street food"],
    menu: [
      { course: "To start", dish: "Yuca fries" },
      { course: "Main", dish: "Cubano" },
      { course: "Dessert", dish: "Beignets" },
    ],
  },
]

export const run = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    for (const { recipes, ...title } of TITLES) {
      let titleId = (
        await ctx.db
          .query("titles")
          .withIndex("by_slug", (q) => q.eq("slug", title.slug))
          .unique()
      )?._id
      const existing = titleId === undefined ? null : await ctx.db.get("titles", titleId)
      if (existing && existing.experience === undefined)
        await ctx.db.patch("titles", existing._id, { experience: title.experience })
      titleId ??= await ctx.db.insert("titles", title)
      for (const recipe of recipes) {
        const hit = await ctx.db
          .query("recipes")
          .withIndex("by_slug", (q) => q.eq("slug", recipe.slug))
          .unique()
        if (hit === null) await ctx.db.insert("recipes", { ...recipe, titleId })
        else if (hit.course === undefined)
          await ctx.db.patch("recipes", hit._id, { course: recipe.course })
      }
    }
    for (const dinner of DINNERS) {
      const title = await ctx.db
        .query("titles")
        .withIndex("by_slug", (q) => q.eq("slug", dinner.title))
        .unique()
      const hit = await ctx.db
        .query("events")
        .withIndex("by_slug", (q) => q.eq("slug", dinner.slug))
        .unique()
      if (title === null) continue
      if (hit !== null) {
        if (hit.categories === undefined)
          await ctx.db.patch("events", hit._id, { categories: dinner.categories })
        continue
      }
      await ctx.db.insert("events", {
        slug: dinner.slug,
        titleId: title._id,
        startsAt: dinner.startsAt,
        address: "Address TBA",
        priceCents: 8500,
        capacity: 40,
        sold: 0,
        published: true,
        categories: dinner.categories,
        note: "Doors at 6:30. Film starts at 7. Each course lands with its scene.",
        menu: dinner.menu,
      })
    }
    return null
  },
})

export const uploadUrl = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
})

export const setPoster = internalMutation({
  args: { slug: v.string(), posterId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const title = await ctx.db
      .query("titles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (title === null) throw new Error(`No title ${args.slug}`)
    if (title.posterId) await ctx.storage.delete(title.posterId)
    await ctx.db.patch("titles", title._id, { posterId: args.posterId })
    return null
  },
})

export const setRecipeImage = internalMutation({
  args: { slug: v.string(), imageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    if (recipe === null) throw new Error(`No recipe ${args.slug}`)
    if (recipe.imageId) await ctx.storage.delete(recipe.imageId)
    await ctx.db.patch("recipes", recipe._id, { imageId: args.imageId })
    return null
  },
})

export const hasPoster = internalQuery({
  args: { slug: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const title = await ctx.db
      .query("titles")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique()
    return title === null || title.posterId !== undefined
  },
})

export const largeImages = internalQuery({
  args: { minBytes: v.number() },
  returns: v.array(
    v.object({
      table: v.union(v.literal("titles"), v.literal("recipes"), v.literal("popups")),
      id: v.string(),
      storageId: v.id("_storage"),
      url: v.string(),
      size: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const found: {
      table: "titles" | "recipes" | "popups"
      id: string
      storageId: Id<"_storage">
      url: string
      size: number
    }[] = []
    const check = async (
      table: "titles" | "recipes" | "popups",
      id: string,
      storageId: Id<"_storage"> | undefined,
    ) => {
      if (!storageId) return
      const file = await ctx.db.system.get("_storage", storageId)
      const url = await ctx.storage.getUrl(storageId)
      if (file && url && file.size >= args.minBytes)
        found.push({ table, id, storageId, url, size: file.size })
    }
    for await (const t of ctx.db.query("titles")) await check("titles", t._id, t.posterId)
    for await (const r of ctx.db.query("recipes")) await check("recipes", r._id, r.imageId)
    for await (const p of ctx.db.query("popups")) await check("popups", p._id, p.imageId)
    return found
  },
})

export const replaceImage = internalMutation({
  args: {
    table: v.union(v.literal("titles"), v.literal("recipes"), v.literal("popups")),
    id: v.string(),
    from: v.id("_storage"),
    to: v.id("_storage"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const field = args.table === "titles" ? "posterId" : "imageId"
    const id = ctx.db.normalizeId(args.table, args.id)
    const doc = id && (await ctx.db.get(args.table, id))
    if (!id || !doc || (doc as Record<string, unknown>)[field] !== args.from) {
      await ctx.storage.delete(args.to)
      return null
    }
    await ctx.db.patch(args.table, id, { [field]: args.to })
    await ctx.storage.delete(args.from)
    return null
  },
})
