// The home page's How it works steps before an admin edits them. Shared with the site.
const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&h=900&q=75`

export const MIN_STEPS = 2
export const MAX_STEPS = 8

export const DEFAULT_STEPS = [
  {
    title: "Walk in",
    text: "Check in at the door and step into the world of the film.",
    imageUrl: photo("1517604931442-7e0c8ed2963c"),
  },
  {
    title: "Get your popcorn",
    text: "Every seat starts with a fresh bag. The trailers are on us.",
    imageUrl: photo("1574267432553-4b4628081c31"),
  },
  {
    title: "Sit down",
    text: "Find your seat at the table, settle in and let the lights go down.",
    imageUrl: photo("1489599849927-2ee91cede3ba"),
  },
  {
    title: "Watch the movie",
    text: "Courses come as the scenes come. When it's on screen, it's on your plate.",
    imageUrl: photo("1414235077428-338989a2e8c0"),
  },
]
