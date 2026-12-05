<p align="center">
  <img src="public/logo192.png" alt="Teach Bound icon" width="88" height="88">
</p>

# Teach Bound: Digital Whiteboard for Education and Collaboration

**A free digital whiteboard for teaching and learning. Open source, ad-free, and nothing to install or sign up for.**

Teach Bound gives educators, students, and teams a simple but capable canvas for sketching ideas, organising notes, and explaining things visually.

---

## Try Teach Bound Live!

Open it in your browser:
**[https://teachbound.com](https://teachbound.com)**

![Teach Bound screenshot](https://github.com/user-attachments/assets/ab02e556-158b-42f1-8885-7124cea6dfa6)

New here? Jump to the **[Help guide](#help-guide)**.

---

## Overview

Teach Bound is an open-source whiteboard built with React. It runs entirely in the browser: your board is saved on your own device as you work, and there is no account, no advert and no tracking of what you draw.

## Key Features

* **Drawing**
    * **Pen** and **highlighter** with smooth, pressure-aware strokes for a stylus
    * **Eraser** that removes ink without touching the paper underneath
    * **Shapes:** rectangle, circle, triangle, line and arrow, with outline and fill colours
    * **Laser pointer** for pointing things out without leaving a mark

* **Content**
    * **Text** in five sizes, with bulleted and numbered lists
    * **Sticky notes** in six colours that you can resize
    * **Images:** add from a file, drag one onto the board, or paste; then resize and rotate

* **Arranging**
    * **Select, move, resize** and nudge with the arrow keys
    * **Right-click menu** on anything on the board
    * **Group** several things so they move as one
    * **Copy, cut, paste, duplicate,** bring to front and send to back
    * **Undo and redo** for every change, including clearing a page

* **The board**
    * **Pages:** as many as you need, each with its own undo history
    * **Paper styles:** blank, grid, graph, ruled, handwriting, dots and music staff
    * **Zoom and pan** from 20% to 500%, with fit-to-screen
    * **Classroom tools:** a countdown timer and a spotlight

* **Saving and sharing**
    * **Saves itself** in your browser as you work
    * **Board files** you can keep, reopen or send to someone
    * **PNG export** at standard, high or ultra quality
    * **Print / PDF** with one sheet per page

* **Interface**
    * **Toolbar your way:** icons, icons with labels, or labels only
    * **Light and dark** appearance (the board itself always stays white, like paper)
    * **Works with** mouse, touch and stylus, on screens from a phone up to a classroom display
    * **Keyboard shortcuts** for every tool

---

## Help guide

- [The basics](#the-basics)
- [Tools](#tools)
- [Selecting, moving and resizing](#selecting-moving-and-resizing)
- [The right-click menu](#the-right-click-menu)
- [Grouping](#grouping)
- [Text and sticky notes](#text-and-sticky-notes)
- [Images](#images)
- [Pages](#pages)
- [Paper styles](#paper-styles)
- [Zooming and moving around](#zooming-and-moving-around)
- [Classroom tools](#classroom-tools)
- [Saving, opening and exporting](#saving-opening-and-exporting)
- [Settings](#settings)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Touch screens and styluses](#touch-screens-and-styluses)
- [Common questions](#common-questions)

### The basics

1. Pick a tool from the bar across the top. The row underneath shows that tool's options, such as colour and width.
2. Draw, type or click on the board.
3. Switch to **Select** (`V`) to move, resize, recolour or delete what you have made.

Everything is saved in your browser as you go. The small status at the right-hand end of the options row tells you when the board was last saved.

### Tools

| Tool | Key | What it does |
| --- | --- | --- |
| Select | `V` | Pick things up to move, resize, recolour, group or delete them |
| Move board | `G` | Drag the board itself around |
| Pen | `P` | Freehand drawing |
| Highlighter | `H` | Wide, see-through strokes for marking things up |
| Eraser | `E` | Rubs out ink. The paper pattern underneath is never erased |
| Text | `T` | Click the board and type |
| Sticky note | `N` | Click the board to place a note, then type |
| Laser pointer | `X` | A glowing trail that fades by itself and is never saved |
| Shapes | `R` `C` `Y` `L` `A` | Rectangle, circle, triangle, line, arrow |
| Add image | `I` | Choose pictures from your device |

Tips for shapes: hold **Shift** while drawing for a perfect square or an even-sided triangle, and to snap a line or arrow to 45° steps.

**Undo**, **Redo** and **Clear** sit beside the tools. Clear empties the current page, and you can undo it.

### Selecting, moving and resizing

With **Select** (`V`):

- **Click** something to select it. **Shift-click** adds to, or removes from, the selection.
- **Drag across empty board** to select everything inside the rectangle you draw.
- **Drag** a selection to move it. On lined or squared paper it snaps to the lines; hold **Alt** to move freely.
- **Arrow keys** nudge the selection by a small step, and **Shift + arrow** by a larger one.
- A single shape, sticky note or image shows **corner handles** for resizing. Hold **Shift** to keep its proportions. Lines and arrows have a handle at each end, and images have an extra handle for **rotating**.
- **Delete** or **Backspace** removes the selection.

While something is selected, the options row offers Duplicate, Copy, Group, To front, To back and Delete, along with the colours that apply to it.

### The right-click menu

Right-click anything on the board to act on it there and then. The menu lists what applies to that item:

- **Edit text** for text and sticky notes
- **Colour**, **Fill** or **Note colour**, depending on what it is
- **Cut**, **Copy**, **Paste here** and **Duplicate**
- **Group** and **Ungroup**
- **Bring to front** and **Send to back**
- **Delete**

If you have several things selected, right-click any one of them and the menu acts on all of them.

Right-click an empty part of the board to **paste**, **add text** or **add a sticky note** exactly there, to **select everything**, or to **fit everything on screen**.

On a touch screen, a long press opens the same menu in browsers that support it.

### Grouping

Grouping ties several things together so they behave as one.

1. Select two or more things (Shift-click each one, or drag a rectangle around them).
2. Right-click and choose **Group**, press **Ctrl/⌘ + G**, or use **Group** in the options row.

Clicking any part of a group selects all of it, and it then moves, copies, recolours and deletes together. A duplicated group is a separate group of its own.

To take a group apart, select it and choose **Ungroup** (**Ctrl/⌘ + Shift + G**). To edit the words in a grouped sticky note or text, double-click it; there is no need to ungroup first.

Grouping a selection that already contains a group merges everything into one group.

### Text and sticky notes

- **Text:** choose **Text** (`T`), click the board and type. **Enter** finishes, **Shift + Enter** starts a new line, and **Esc** cancels.
- **Lists:** choose a bulleted or numbered list in the options row. Shift + Enter then starts the next item for you.
- **Size and colour** are in the options row, both while you type and afterwards when the text is selected.
- **Sticky notes:** choose **Sticky note** (`N`) and click where it should go. Drag a corner to resize it, and pick its colour from the options row.
- **Editing later:** double-click a text or sticky note with the Select tool, or right-click it and choose **Edit text**.

### Images

Add pictures in any of three ways:

- the **Add image** button (`I`)
- **dragging** image files from your computer onto the board
- **pasting** a copied image with Ctrl/⌘ + V

A new image is selected straight away so you can move it, resize it from a corner, or turn it with the rotate handle. Large photos are scaled down as they are added to keep the board quick.

### Pages

The page controls are at the bottom left.

- **‹ ›** move between pages (**Page Up** and **Page Down** also work).
- **+** adds a blank page after the current one.
- **Duplicate** copies the current page.
- **Delete** removes the current page.

Each page keeps its own undo history and remembers where you were looking.

### Paper styles

**Paper** in the toolbar changes what the board looks like underneath your work: Blank, Grid, Graph, Ruled, Handwriting, Dots or Music staff. The paper is included when you export, and the eraser never removes it.

### Zooming and moving around

- **Scroll** to move around the board.
- **Pinch**, or hold **Ctrl/⌘ and scroll**, to zoom.
- Hold **Space** and drag to move the board with any tool, or use the **Move board** tool (`G`).
- The zoom controls are at the bottom right. **+** and **−** zoom, **0** returns to 100%, and **1** fits everything on screen.

### Classroom tools

- **Timer:** a countdown with one, two, five and ten minute presets, plus start, pause and reset. It chimes when time is up.
- **Spotlight:** dims the board except for the area around your pointer, to hold attention on one thing. Press **Esc** to turn it off.
- **Laser pointer** (`X`): a trail that follows your pointer and fades. Nothing is added to the board.

None of these change what is on the board or appear in exports.

### Saving, opening and exporting

- **Automatic saving:** the board is kept in this browser on this device. Press **Ctrl/⌘ + S** to save immediately.
- **File → Save as a board file** downloads the whole board, every page, as one file. Keep it as a backup, move it to another computer, or send it to a colleague.
- **File → Open a board file…** adds that file's pages to the board you have open. You can also drag a board file onto the board.
- **File → Export this page as an image** saves a PNG at Standard, High or Ultra quality. The image covers everything on the page, not only the part in view.
- **File → Print or save as PDF** opens your browser's print window with one sheet per page. Choose "Save as PDF" there to get a PDF.
- **File → New board** starts again with one blank page. A message offers **Undo** if you did not mean it.

### Settings

- **Toolbar buttons:** Icons, Icons + labels, or Labels. The change applies immediately and is remembered.
- **Appearance:** Match device, Light or Dark.
- **Keyboard shortcuts** opens the full list (or press `?`).

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `V` `G` `P` `H` `E` `T` `N` `X` | Select, Move board, Pen, Highlighter, Eraser, Text, Sticky note, Laser |
| `R` `C` `Y` `L` `A` | Rectangle, Circle, Triangle, Line, Arrow |
| `I` | Add image |
| Ctrl/⌘ + `Z` | Undo |
| Ctrl/⌘ + Shift + `Z` | Redo |
| Ctrl/⌘ + `C` / `X` / `V` | Copy / Cut / Paste |
| Ctrl/⌘ + `D` | Duplicate |
| Ctrl/⌘ + `A` | Select everything |
| Ctrl/⌘ + `G` | Group |
| Ctrl/⌘ + Shift + `G` | Ungroup |
| Ctrl/⌘ + `S` | Save now |
| `Delete` | Delete the selection |
| Arrow keys | Nudge the selection (Shift for bigger steps) |
| `]` / `[` | Bring to front / Send to back |
| `Space` + drag | Move the board |
| `+` / `−` / `0` / `1` | Zoom in / Zoom out / 100% / Fit everything |
| `Page Up` / `Page Down` | Previous / Next page |
| `Esc` | Deselect, or cancel what you are typing |
| `?` | Show the shortcut list |

### Touch screens and styluses

- A **stylus** draws with pressure: press harder for a thicker line. A stylus's eraser button erases.
- **Two fingers** pinch to zoom and drag to move the board.
- While a stylus is in use, a resting palm is ignored.
- On a phone the toolbar is a single row that you swipe sideways.

### Common questions

**Where is my board kept?**
In your browser's storage on the device you are using. It is not uploaded anywhere. Clearing your browsing data, or using a private window, removes it, so use **File → Save as a board file** for anything you want to keep.

**What happens if I reload or close the page?**
Your board comes back: it is saved in the browser as you work. A reload does clear the undo history, and any text you are still typing is lost, so your browser asks you to confirm first. Browsers use their own wording for that question ("Changes you made may not be saved"). If you choose to stay, Teach Bound tells you exactly what the reload would have cost. The one case where a reload can lose drawings is when the browser's storage is full and saving has stopped; Teach Bound warns you when that happens.

**Can I move a board to another computer?**
Yes. Save it as a board file, then open that file in Teach Bound on the other computer.

**I erased across something and then moved it. Why did the gap stay behind?**
The eraser rubs out ink at a place on the board rather than changing the thing underneath, so the erased area does not travel with what you move. Use Undo, or delete and redraw.

**Can several people draw on the same board at once?**
Not yet. Live collaboration is being built and is switched off in this version.

**Something is not working. Where do I report it?**
Open an issue on [GitHub](https://github.com/sai-educ/TeachBound/issues) or use the **Send feedback** link at the bottom of the board.

---

## Tech Stack

* **Frontend:** React 19 on Create React App, plain JavaScript
* **Drawing:** layered HTML canvas with high-DPI scaling and Pointer Events
* **Styling:** hand-written CSS with light and dark themes
* **Icons:** Lucide React
* **Font:** Open Sans
* **Hosting:** Vercel
* **Collaboration (switched off for now):** Yjs, with a Node server in `server/` and a Cloudflare Worker in `worker/`
* **Development:** Built using vibe coding techniques with Claude and Gemini AI assistants

## Getting Started

### Use Online
1. Visit [https://teachbound.com](https://teachbound.com)
2. Pick a tool from the toolbar
3. Draw, type or click on the board
4. Use the options row for colours, line width and text size

### Run Locally
1. Clone the repository:
   ```bash
   git clone https://github.com/sai-educ/TeachBound.git
   cd TeachBound
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the whiteboard:
   ```bash
   npm run start:frontend
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser

`npm start` runs the whiteboard together with the collaboration server. For that, install the server's dependencies first with `cd server && npm install`.

To run the tests once:

```bash
CI=true npm test -- --watchAll=false
```

## Contribution

We believe in the power of open-source and warmly welcome contributions! Whether it's a bug report, feature suggestion, or a pull request, your input is valuable.

### How to Contribute
1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

Guidance for AI coding agents working in this repository is in [AGENTS.md](AGENTS.md).

## About the Developer

Teach Bound is developed and maintained by **Sai Gattupalli, PhD**, College of Education, University of Massachusetts Amherst.

Created for educators, by an educator who understands the needs of modern teaching and learning environments.

## License

Teach Bound is licensed under the **Creative Commons Attribution-NonCommercial 4.0 International License (CC BY-NC 4.0)**.

This means:
- ✅ You can use, share, and adapt the software for non-commercial purposes
- ✅ You must give appropriate credit
- ❌ Commercial use is not permitted without permission

[Learn more about the license](http://creativecommons.org/licenses/by-nc/4.0/)

## Support

For questions, suggestions, or support:
- Read the [Help guide](#help-guide)
- Open an issue on [GitHub](https://github.com/sai-educ/TeachBound/issues)
- Visit our website: [https://teachbound.com](https://teachbound.com)

---

**Made with ❤️ for the education community**
