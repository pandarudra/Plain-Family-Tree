<img src="icon.svg" alt="" width="72" height="72">

# Plain Family Tree

Draw a family tree in your browser, then copy it into Word as boxes and text you can still edit.

Free, private and usable offline. No account needed.

[![Install Family Tree](docs/install.svg)](https://pandarudra.github.io/plain-family-tree/)

![A small example tree with the settings panel beside it](docs/screenshot.png)

## Use it

**Install it:** press the button above to open the app, then choose **Install app** at the top. That works in Chrome and Edge. On an iPhone or iPad, use Share, Add to Home Screen. In any other browser you can use the page without installing it.

**Or keep it as a file:** download [index.html](index.html) and open it. That one file is the whole program.

It is tested in Chrome; other current browsers should work. Click a name to change it. **Help** in the page lists the keyboard shortcuts.

- **Compact layout.** Branches slide in under shorter neighbours, so wide families take less paper.
- **Text where you need it.** Add small text inside a box, or text beside the line that leads to a person, such as a spouse or a date.
- **Your own look.** Set sizes, colours and line lengths for the whole tree or for one person.
- **Easy to rearrange.** Reorder brothers and sisters, move a person and their descendants to another parent, undo and redo.
- **Any script your fonts support.** Names can be in any language.

## Get it into a document

| Choose | You get |
| --- | --- |
| Copy for Word | Editable boxes, text and lines to paste into an open document |
| Export, Export to Word | A `.docx` file with the same editable tree, on A4 or A3 |
| Export, Export PNG or Copy picture | A picture |
| Export, Print or save as PDF | One A3 page |

Copy for Word needs the Word desktop app. Programs that don't understand Word's shapes, probably including Word in the browser, get a picture instead; use Export to Word there.

The Word output has been checked against the file format's schema and in LibreOffice, but not yet in Microsoft Word itself. If something looks wrong, please open an issue with your Word version and a screenshot that has no real names in it.

## Your data

The tree is saved in your browser on every change and is never sent anywhere. The installed app and a downloaded file keep separate trees. Clearing browser data erases it, so keep a copy with **File, Save backup**. **File, Open backup** loads it again, on this computer or another.

## Contribute

Everything is in `index.html`, with no build step (`sw.js` and `manifest.webmanifest` only make it installable): edit it and reload. One function, `layout()`, decides where everything goes, and the screen, print, picture and Word versions all draw from it.

```sh
npm install
npx playwright install chromium
npm test
```

Please add a test for any change in behaviour, and keep the page free of requests to other sites and runtime dependencies. Use made-up names in tests, issues and screenshots. `.gitignore` skips `private/` and exported trees so that real families stay out of the repository.

## Licence

[MIT](LICENSE)
