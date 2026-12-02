Yes. From the screenshot, the website uses a **corporate technology / energy-sector palette** centered around **deep navy blue, bright blue, white, light green, and red-orange accents**.

### 🎨 Main Colour Scheme

| Colour                    | Approx. HEX | Usage                                                       |
| ------------------------- | ----------- | ----------------------------------------------------------- |
| 🔵 **Deep Navy**          | `#002040`   | Main dark sections, footer, solutions section, testimonials |
| 🔵 **Dark Blue**          | `#003B66`   | Secondary backgrounds and UI elements                       |
| 🔵 **Corporate Blue**     | `#004A8F`   | Headings, links, buttons, branding                          |
| 🔵 **Bright Blue**        | `#0066B3`   | Icons, highlights, interactive elements                     |
| 🟢 **Light Green**        | `#E8F5E8`   | Enquiry/form section backgrounds, soft accents              |
| 🟢 **Green**              | `#4CAF50`   | Sustainability/energy-related accents                       |
| 🔴 **Coral / Red-Orange** | `#FF4B3E`   | CTA buttons, labels, small section tags                     |
| ⚪ **White**               | `#FFFFFF`   | Cards, navigation, text on dark sections                    |
| ◻️ **Very Light Gray**    | `#F5F7F8`   | Page backgrounds and subtle sections                        |
| ⚫ **Near Black**          | `#07151F`   | Footer overlays and very dark text                          |

### The visual hierarchy

I'd describe the palette approximately like this:

```text
                    LITH-ON COLOUR SYSTEM

                         NAVY BLUE
                         #002040
                            │
              ┌─────────────┴─────────────┐
              │                           │
        CORPORATE BLUE              DARK BLUE
         #004A8F                    #003B66
              │
              ▼
       Bright Blue #0066B3
              │
              │
    ┌─────────┴─────────┐
    │                   │
LIGHT GREEN          CORAL RED
 #E8F5E8             #FF4B3E
    │                   │
    ▼                   ▼
Backgrounds           CTAs
Energy/Sustainability Labels
```

### 🟦 Most important colour

The **deep navy `#002040`** is clearly the dominant brand colour. It appears in:

* Solutions section
* Testimonials section
* Footer
* Dark navigation/branding elements
* Major content blocks

It gives the website a **B2B industrial / energy / engineering** character.

### 🟢 The green is intentionally subtle

The green isn't being used as a dominant brand colour. It's mainly used to communicate:

**Energy → Sustainability → Clean technology**

For example, the enquiry section has a very pale green background, while the product/technology imagery provides stronger greens naturally.

### 🔴 The red/coral is an accent colour

The coral/red-orange is particularly useful because it contrasts strongly with the navy:

`#002040` → background
`#FF4B3E` → action

You can see it in:

* `NEW / FEATURED` type labels
* CTA buttons
* Small section badges
* Important visual indicators

This is a good **10–15% accent colour**, rather than something to use everywhere.

---

## If you're recreating this website

I would use this as the practical design system:

```css
:root {
  /* Primary */
  --navy: #002040;
  --blue-dark: #003B66;
  --blue: #004A8F;
  --blue-bright: #0066B3;

  /* Accent */
  --coral: #FF4B3E;

  /* Sustainability */
  --green: #4CAF50;
  --green-light: #E8F5E8;

  /* Neutrals */
  --white: #FFFFFF;
  --gray-50: #F5F7F8;
  --gray-100: #E8ECEF;
  --gray-600: #64748B;
  --black: #07151F;
}
```

### Recommended usage ratio

```text
Navy / Dark Blue       ████████████████████  40%
White                   ███████████████       30%
Light Gray              ████████              12%
Corporate Blue          ██████                10%
Light Green             ███                    5%
Coral/Red               ██                     3%
```

So overall, the design language is:

**Deep Navy + Corporate Blue + White + Soft Green + Coral CTA**

It's a fairly strong palette for a **battery / BESS / energy storage / industrial technology company** because the navy communicates engineering and reliability, green supports the energy/sustainability message, and coral gives the interface enough visual energy for CTAs.
