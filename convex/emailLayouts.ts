// Ready-made email layouts. Each is an ordinary set of sections, so the fill-in form and the
// builder edit the same thing. Item names are the form's field labels.
import type { Background, Item, Section } from "./emailDesign"

type TextItem = Extract<Item, { kind: "text" }>
type ImageItem = Extract<Item, { kind: "image" }>
type ButtonItem = Extract<Item, { kind: "button" }>

function make() {
  let n = 0
  const id = () => `l${++n}`
  const text = (name: string, text: string, o: Partial<TextItem> = {}): TextItem => ({
    id: id(),
    name,
    hidden: false,
    kind: "text",
    text,
    font: "body",
    size: 15,
    color: "#111111",
    align: "left",
    space: 12,
    ...o,
  })
  const image = (name: string, o: Partial<ImageItem> = {}): ImageItem => ({
    id: id(),
    name,
    hidden: false,
    kind: "image",
    fill: false,
    width: 100,
    ratio: 2 / 3,
    align: "center",
    href: "",
    space: 0,
    ...o,
  })
  const button = (name: string, label: string, o: Partial<ButtonItem> = {}): ButtonItem => ({
    id: id(),
    name,
    hidden: false,
    kind: "button",
    label,
    href: "",
    fill: "#111111",
    ink: "#ffffff",
    align: "left",
    space: 20,
    ...o,
  })
  const section = (name: string, o: Partial<Section>, layers: Item[]): Section => ({
    id: id(),
    name,
    hidden: false,
    color: "#ffffff",
    height: 0,
    valign: "top",
    padding: 48,
    ...o,
    layers,
  })
  return { text, image, button, section }
}

export const LAYOUTS: {
  id: string
  name: string
  description: string
  background: Background
  sections: () => Section[]
}[] = [
  {
    id: "spotlight",
    name: "Spotlight",
    description: "A big photo with the headline and two buttons on it, then a two-column story.",
    background: { color: "#000000" },
    sections: () => {
      const { text, button, section } = make()
      const ink = "#ffffff"
      return [
        section("Hero", { color: "#4a3036", height: 420, valign: "middle", padding: 56 }, [
          text("Small line", "Scenes & Supper presents", {
            font: "label",
            size: 13,
            color: ink,
            align: "center",
            space: 0,
          }),
          text("Headline", "{movie}", { font: "title", size: 64, color: ink, align: "center" }),
          text("Tagline", "Dinner and a movie, scene by scene", {
            font: "body",
            size: 18,
            color: ink,
            align: "center",
          }),
          button("Buttons", "Get tickets", {
            align: "center",
            fill: "#ffffff",
            ink: "#111111",
            space: 28,
            second: { label: "See the menu", href: "" },
          }),
        ]),
        section("Story", { columns: 2 }, [
          text("Heading", "What's on the menu?", {
            font: "title",
            size: 30,
            color: "#111111",
            space: 0,
          }),
          text(
            "Body",
            "Every course is cooked from the film and served the moment its scene plays. Popcorn on arrival, every dish on screen, all night long.",
            {
              color: "#444444",
              space: 0,
              col: 1,
            },
          ),
        ]),
      ]
    },
  },
  {
    id: "news",
    name: "Headlines",
    description:
      "A bold coloured banner, a featured story with a photo, then a grid of four stories.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, button, section } = make()
      const story = (n: number, col: number) => [
        image(`Story ${n} photo`, { col, ratio: 0.66 }),
        text(`Story ${n} title`, "Story title", {
          col,
          font: "title",
          size: 20,
          color: "#111111",
          space: 14,
        }),
        text(`Story ${n} text`, "A line or two about this story.", {
          col,
          size: 13,
          color: "#555555",
          space: 6,
        }),
        button(`Story ${n} button`, "Read more", {
          col,
          fill: "#f5c518",
          ink: "#111111",
          space: 12,
        }),
      ]
      return [
        section("Banner", { color: "#f5c518", padding: 48 }, [
          text("Small line", "This month", {
            font: "label",
            size: 13,
            color: "#111111",
            align: "center",
            space: 0,
          }),
          text("Headline", "What's cooking", {
            font: "title",
            size: 52,
            color: "#111111",
            align: "center",
          }),
        ]),
        section("Featured story", { columns: 2, padding: 40 }, [
          text("Title", "Featured story", { font: "title", size: 26, color: "#111111", space: 0 }),
          text(
            "Text",
            "Tell people about the next dinner, a new recipe or something behind the scenes.",
            {
              color: "#555555",
            },
          ),
          button("Button", "Read more", { fill: "#111111", ink: "#ffffff" }),
          image("Photo", { col: 1, ratio: 0.75 }),
        ]),
        section("Stories heading", { padding: 0 }, [
          text("Heading", "More stories", {
            font: "title",
            size: 30,
            color: "#111111",
            align: "center",
            space: 0,
          }),
        ]),
        section("Stories, row 1", { columns: 2, padding: 32 }, [...story(1, 0), ...story(2, 1)]),
        section("Stories, row 2", { columns: 2, padding: 32, paddingBottom: 56 }, [
          ...story(3, 0),
          ...story(4, 1),
        ]),
      ]
    },
  },
  {
    id: "feature",
    name: "Feature",
    description: "An intro beside a photo, a coloured feature band, then three reasons in columns.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, button, section } = make()
      const reason = (n: number, col: number, title: string) => [
        image(`Reason ${n} icon`, { col, width: 40, ratio: 1 }),
        text(`Reason ${n} title`, title, {
          col,
          font: "title",
          size: 22,
          color: "#333333",
          align: "center",
          space: 14,
        }),
        text(`Reason ${n} text`, "A short line about it.", {
          col,
          size: 13,
          color: "#666666",
          align: "center",
          space: 6,
        }),
        button(`Reason ${n} button`, "More", {
          col,
          align: "center",
          fill: "#e8665a",
          ink: "#ffffff",
          space: 14,
        }),
      ]
      return [
        section("Intro", { columns: 2, valign: "middle" }, [
          text("Text", "We screen a film and cook the food you see on screen.", {
            size: 17,
            color: "#333333",
            space: 0,
          }),
          image("Photo", { col: 1, ratio: 1.2 }),
        ]),
        section("Feature band", { color: "#a9c3e0" }, [
          text("Heading", "Every course, on cue", {
            font: "title",
            size: 40,
            color: "#ffffff",
            align: "center",
            space: 0,
          }),
          image("Photo", { width: 80, ratio: 0.5, space: 24 }),
          text("Text", "Each dish lands the moment its scene plays.", {
            color: "#ffffff",
            align: "center",
            space: 24,
          }),
          button("Button", "Book a seat", {
            align: "center",
            fill: "#f6d34a",
            ink: "#111111",
          }),
        ]),
        section("Reasons heading", { padding: 40 }, [
          text("Heading", "Why come", {
            font: "title",
            size: 32,
            color: "#333333",
            align: "center",
            space: 0,
          }),
        ]),
        section("Reasons", { columns: 3, padding: 0, paddingBottom: 56 }, [
          ...reason(1, 0, "Film"),
          ...reason(2, 1, "Food"),
          ...reason(3, 2, "Friends"),
        ]),
      ]
    },
  },
  {
    id: "event",
    name: "Event",
    description:
      "A photo with the event name, date and ticket button on it, then three details and a welcome.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, section, button } = make()
      const ink = "#ffffff"
      const detail = (n: number, col: number, title: string) => [
        image(`Detail ${n} icon`, { col, width: 30, ratio: 1 }),
        text(`Detail ${n} title`, title, {
          col,
          font: "label",
          size: 12,
          color: "#111111",
          align: "center",
          space: 14,
        }),
        text(`Detail ${n} text`, "A short line about it.", {
          col,
          size: 13,
          color: "#777777",
          align: "center",
          space: 6,
        }),
      ]
      return [
        section("Hero", { color: "#1f5fa8", height: 380, valign: "middle", padding: 56 }, [
          text("Headline", "{movie}", { font: "title", size: 48, color: ink, space: 0 }),
          text("Date and place", "Friday, 7pm · Pittsburgh", { size: 15, color: ink }),
          button("Button", "Get tickets", { fill: "#ffffff", ink: "#1f5fa8", space: 24 }),
        ]),
        section("About heading", { padding: 48 }, [
          text("Heading", "About the night", {
            font: "title",
            size: 30,
            color: "#111111",
            align: "center",
            space: 0,
          }),
        ]),
        section("Details", { columns: 3, padding: 0 }, [
          ...detail(1, 0, "The film"),
          ...detail(2, 1, "The menu"),
          ...detail(3, 2, "The room"),
        ]),
        section("Welcome", { columns: 2, color: "#f4f6f8", valign: "middle" }, [
          text("Heading", "Welcome to the table", {
            font: "title",
            size: 28,
            color: "#111111",
            space: 0,
          }),
          text("Text", "Doors open half an hour early. Popcorn's on us.", {
            color: "#666666",
            space: 0,
            col: 1,
          }),
        ]),
      ]
    },
  },
  {
    id: "menu",
    name: "Menu",
    description:
      "The night course by course: each dish with its scene photo, then a booking button.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, button, section } = make()
      const cream = "#f4efe6"
      const course = (n: number, name: string, scene: string) =>
        section(`Course ${n}`, { color: "#111111", columns: 2, valign: "middle", padding: 28 }, [
          image(`Course ${n} photo`, { ratio: 1 }),
          text(`Course ${n} label`, `Course ${n}`, {
            col: 1,
            font: "label",
            size: 12,
            color: "#a8a29a",
            space: 0,
          }),
          text(`Course ${n} dish`, name, { col: 1, font: "title", size: 26, color: cream }),
          text(`Course ${n} scene`, scene, { col: 1, size: 14, color: "#c9c3ba", space: 8 }),
        ])
      return [
        section("Title", { color: "#111111", padding: 56 }, [
          text("Small line", "Tonight's menu", {
            font: "label",
            size: 13,
            color: "#a8a29a",
            align: "center",
            space: 0,
          }),
          text("Headline", "{movie}", { font: "title", size: 56, color: cream, align: "center" }),
          text("Intro", "Every course arrives the moment its scene plays.", {
            size: 16,
            color: "#c9c3ba",
            align: "center",
            space: 16,
          }),
        ]),
        course(1, "The first dish", "Served when the opening scene plays."),
        course(2, "The second dish", "Served halfway through, right on cue."),
        course(3, "Dessert", "Served as the credits roll."),
        section("Book", { color: "#111111", padding: 56 }, [
          text("Text", "Seats are limited.", {
            font: "title",
            size: 22,
            color: cream,
            align: "center",
            space: 0,
          }),
          button("Button", "Get tickets", { align: "center", fill: cream, ink: "#111111" }),
        ]),
      ]
    },
  },
  {
    id: "letter",
    name: "Letter",
    description:
      "A simple note: a heading, a few paragraphs and one button. Good for news and updates.",
    background: { color: "#1a1a1a" },
    sections: () => {
      const { text, button, section } = make()
      return [
        section("Letter", { color: "#ffffff", padding: 56 }, [
          text("Greeting", "Hi there,", { font: "title", size: 28, color: "#111111", space: 0 }),
          text(
            "Message",
            "We wanted to share some news with you.\n\nWrite a few short paragraphs here. Keep it personal: this is a note from the kitchen, not an advert.",
            { size: 16, color: "#333333", space: 20 },
          ),
          button("Button", "Find out more", { fill: "#111111", ink: "#ffffff", space: 28 }),
          text("Sign-off", "See you at the table,\nScenes & Supper", {
            size: 15,
            color: "#333333",
            space: 32,
          }),
        ]),
      ]
    },
  },
  {
    id: "recipe",
    name: "Recipe",
    description:
      "One dish from a film: a big photo, ingredients beside the method, and a link to the full recipe.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, button, section } = make()
      return [
        section("Photo", { padding: 0 }, [image("Dish photo", { bleed: true, ratio: 0.6 })]),
        section("Title", { color: "#fbf7f0", padding: 40 }, [
          text("Small line", "Cook it at home", {
            font: "label",
            size: 12,
            color: "#9a6b3f",
            align: "center",
            space: 0,
          }),
          text("Dish name", "The dish from {movie}", {
            font: "title",
            size: 34,
            color: "#111111",
            align: "center",
          }),
          text("Intro", "The one everyone asked about. Here's how we make it.", {
            size: 15,
            color: "#555555",
            align: "center",
            space: 12,
          }),
        ]),
        section("Recipe", { color: "#fbf7f0", columns: 2, padding: 0 }, [
          text("Ingredients heading", "You'll need", {
            font: "label",
            size: 12,
            color: "#9a6b3f",
            space: 0,
          }),
          text("Ingredients", "• 2 cups of this\n• 1 tbsp of that\n• A pinch of salt", {
            size: 14,
            color: "#333333",
          }),
          text("Method heading", "Method", {
            col: 1,
            font: "label",
            size: 12,
            color: "#9a6b3f",
            space: 0,
          }),
          text("Method", "1. Start here.\n2. Then this.\n3. Serve while the scene plays.", {
            col: 1,
            size: 14,
            color: "#333333",
          }),
        ]),
        section("Button", { color: "#fbf7f0", padding: 32, paddingBottom: 56 }, [
          button("Button", "See the full recipe", {
            align: "center",
            fill: "#111111",
            ink: "#ffffff",
            space: 0,
          }),
        ]),
      ]
    },
  },
  {
    id: "reminder",
    name: "Reminder",
    description:
      '"See you soon": the date in big type, time, place and what to know, and a ticket button.',
    background: { color: "#000000" },
    sections: () => {
      const { text, button, section } = make()
      const cream = "#f4efe6"
      const fact = (n: number, col: number, label: string, value: string) => [
        text(`Detail ${n} label`, label, {
          col,
          font: "label",
          size: 11,
          color: "#8a857e",
          align: "center",
          space: 0,
        }),
        text(`Detail ${n}`, value, { col, size: 15, color: cream, align: "center", space: 6 }),
      ]
      return [
        section("Top", { color: "#0d0d0d", padding: 64 }, [
          text("Small line", "See you soon", {
            font: "label",
            size: 13,
            color: "#8a857e",
            align: "center",
            space: 0,
          }),
          text("Date", "Friday", { font: "title", size: 72, color: cream, align: "center" }),
          text("Movie", "{movie}", {
            font: "body",
            size: 20,
            color: cream,
            align: "center",
            space: 8,
          }),
        ]),
        section("Details", { color: "#1a1a1a", columns: 3, padding: 32 }, [
          ...fact(1, 0, "Doors", "6:30pm"),
          ...fact(2, 1, "Where", "The venue"),
          ...fact(3, 2, "Bring", "Your ticket"),
        ]),
        section("Note", { color: "#0d0d0d", padding: 48 }, [
          text("Note", "Let us know about allergies by replying to this email.", {
            size: 15,
            color: "#c9c3ba",
            align: "center",
            space: 0,
          }),
          button("Button", "View my ticket", {
            align: "center",
            fill: cream,
            ink: "#111111",
            space: 24,
          }),
        ]),
      ]
    },
  },
  {
    id: "recap",
    name: "Thank you",
    description:
      "After the night: a thank-you, four photos from the evening, and buttons for a review and the next dinner.",
    background: { color: "#000000" },
    sections: () => {
      const { text, image, button, section } = make()
      return [
        section("Thanks", { color: "#f4efe6", padding: 56 }, [
          text("Headline", "Thank you", {
            font: "title",
            size: 56,
            color: "#111111",
            align: "center",
            space: 0,
          }),
          text(
            "Message",
            "Thanks for spending {movie} night with us. Here are a few moments from the evening.",
            {
              size: 16,
              color: "#444444",
              align: "center",
              space: 16,
            },
          ),
        ]),
        section("Photos, row 1", { color: "#f4efe6", columns: 2, padding: 0 }, [
          image("Photo 1", { ratio: 0.75 }),
          image("Photo 2", { ratio: 0.75, col: 1 }),
        ]),
        section("Photos, row 2", { color: "#f4efe6", columns: 2, padding: 24 }, [
          image("Photo 3", { ratio: 0.75 }),
          image("Photo 4", { ratio: 0.75, col: 1 }),
        ]),
        section("Next", { color: "#f4efe6", padding: 40, paddingBottom: 56 }, [
          text("Text", "Tell us how it went, and see what's next.", {
            font: "body",
            size: 18,
            color: "#111111",
            align: "center",
            space: 0,
          }),
          button("Buttons", "Leave a review", {
            align: "center",
            fill: "#111111",
            ink: "#ffffff",
            second: { label: "Next dinner", href: "" },
          }),
        ]),
      ]
    },
  },
]
