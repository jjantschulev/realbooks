# Real Books

Search and read the Real Book scans on a phone or iPad. One Cloudflare Worker serves the app and the pages from R2.

- `data/master-index.csv`: every song, its book and its first page. Each row was checked against the page image.
- `src/`: the app (no framework). `src/books.ts` lists the books.
- `worker/`: checks the password and serves `/pages/<book>/<page>.png` from the `realbooks` R2 bucket.

## Commands

```sh
npm install
npm run dev                                  # app only, no pages
npm run preview                              # app and Worker, local R2
npm run deploy                               # build and publish
npx wrangler secret put PASSWORD             # change the password
npm run convert-pages -- <jpeg-dir> <png-dir>  # scans to 4-level grey PNG
npm run upload-pages -- <png-dir>            # PNG pages to R2
```
