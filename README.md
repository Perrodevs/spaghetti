# Spaghetti

**Drop a black hole on any web page.**

[Try it on its website](https://perrodevs.github.io/spaghetti/en/) | [Español](README.es.md)

[![A news page falling into a black hole: words come loose and the photo stretches](docs/demo.webp)](https://perrodevs.github.io/spaghetti/en/)

Click the icon and the page starts to fall. Words come loose one by one, images stretch into noodles, and light bends around the hole. When nothing is left, the page bursts back out, exactly as it was.

The name comes from [spaghettification](https://en.wikipedia.org/wiki/Spaghettification), the word for what gravity does to anything that falls into a black hole.

## Install with your agent

Paste this to your agent:

```text
Download https://github.com/Perrodevs/spaghetti into a permanent folder, read README.md and help me install Spaghetti in Chrome. Before installing, tell me which permissions it asks for.
```

## Install by hand

You need Chrome 116 or later.

1. [Download the ZIP](https://github.com/Perrodevs/spaghetti/archive/refs/heads/main.zip) and unzip it into a folder you will not move or delete.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select the folder that contains `manifest.json`.
3. Pin Spaghetti from the puzzle icon.

## Use

| Do this | To |
| --- | --- |
| Click the icon, or press `Alt+Shift+S` | Drop the black hole |
| Drag the hole | Move it, and hold back the ending |
| Press `Esc`, or click the icon again | Get the page back |

It does not work on Chrome's own pages or the Chrome Web Store. The icon shows a **!** there.

## Your page is safe

Spaghetti never edits the page. It draws an animated copy on top, made from a picture of the visible part of the tab, and removes it at the end. Whatever you had typed is still there.

It can only see a tab when you click the icon. The picture stays in your browser, nothing is stored and nothing is sent.

## How it works

- `background.js` takes the picture and starts the animation.
- `spaghetti.js` cuts it into words and images. Each piece is a grid whose points fall at different speeds, which is what stretches it.
- The hole is drawn in WebGL by following light rays through curved space (the Schwarzschild solution). The page around it is bent with a simpler lens formula, and the falling speeds are chosen to look good, not to be exact.

## License

[MIT](LICENSE). Made by [poshoDEV](https://github.com/Perrodevs). The website uses the Anybody typeface, under the [OFL](docs/OFL.txt).
