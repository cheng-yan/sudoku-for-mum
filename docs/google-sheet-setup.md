# Syncing progress to a Google Sheet

Once this is set up, every game mum finishes adds a row to the sheet: date, difficulty, time taken, hints, streak and so on. Her devices share progress through the sheet, and mum never has to sign in.

It takes about 5 minutes. Apps Script is not available in the Google Sheets phone app, so do this in a computer browser.

## 1. Create the sheet and paste the code

1. Open [Google Sheets](https://sheets.new) and create a blank spreadsheet, e.g. "奶妮数独记录".
2. Open **Extensions → Apps Script** (扩展程序 → Apps Script).
3. Delete the code in the editor and paste the whole of [`apps-script/Code.gs`](../apps-script/Code.gs).
4. Click 💾 Save.

## 2. Test it (optional)

1. Choose **testWrite** in the function dropdown and click **Run**.
2. The first run asks for permission: choose your Google account → "Advanced" → "Go to … (unsafe)" → "Allow". It's your own script; Google is just warning you.
3. Back in the sheet there should be a new 记录 tab with one 测试 row. You can delete that row.

## 3. Deploy it as a web app

1. Top right: **Deploy → New deployment**.
2. Under the gear icon, choose **Web app**.
3. Settings:
   - **Execute as:** Me
   - **Who has access:** **Anyone** (so mum doesn't have to sign in)
4. Click **Deploy** and copy the **web app URL** (it ends in `/exec`).

Open that URL in a browser. If you see "奶妮数独同步接口正常 ✅", it works.

## 4. Put the URL in the app

Edit [`js/config.js`](../js/config.js) and paste the URL into `sheetUrl`:

```js
sheetUrl: 'https://script.google.com/macros/s/xxxxxxxx/exec',
```

You can edit and commit it directly on GitHub; the site updates a minute or two later. Mum's app starts syncing the next time it opens, including games played before.

The sync status is shown at the bottom of the app's settings screen.

## Set a sync passcode (keeps strangers out)

The repository is public, so anyone can see the sheet URL. With a passcode, nobody without it can read the records or write to the sheet. Playing is never blocked; only syncing needs the passcode.

1. In the Apps Script editor, click **⚙️ Project Settings** (项目设置) on the left.
2. Scroll to **Script properties** (脚本属性) and click **Add script property**:
   - Property: `PASSCODE`
   - Value: a number, ideally 6 digits
3. Click **Save script properties**.
4. Make sure the editor has the latest `Code.gs`, then **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.

After that, each device asks for the passcode once and remembers it. Enter it once on mum's iPad and once on her iPhone. If she doesn't know it, she can tap 先跳过 (skip) and keep playing; games stay on the device and upload once the passcode is entered.

To change the passcode, just change the property value (no redeploy needed), then enter the new one on each device under 设置 → 修改同步密码.

## Several devices, a new phone, or cleared data

The sheet is the shared copy. Every time the app opens or comes back to the foreground, it merges in games from the sheet, so mum's iPad and iPhone show the same progress. A new device, or one with cleared browser data, gets the streak, XP and badges back automatically. You can also tap 从 Google 表格恢复进度 under 设置 → 进度备份.

## Writing encouraging messages for mum

With the latest `Code.gs`, a **留言** tab appears in the sheet after the first sync. Write one message per row in column A, starting at row 2, for example:

> 奶妮，今天又做完一局，太棒了！

Most of the time, mum's win screen shows one of your messages at random, marked with 💌. The app reads the latest messages each time it opens, so you can add, edit or delete them whenever you like. Without any, it uses its built-in messages.

## Updating Code.gs later

Replace the whole editor contents with the latest [`apps-script/Code.gs`](../apps-script/Code.gs) and save. Then **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. The URL stays the same, so `config.js` doesn't change.

To check: open `your URL?action=export` in a browser. Before a passcode is set you should see `{"ok":true,"games":[...]}`; once a passcode is set, add `&code=your passcode`.

## Tips

- To see at a glance whether mum played today, put `=COUNTIF(记录!A:A, TODAY())` in any cell.
- Without a passcode, anyone with the URL can write rows and read game records (dates, difficulty, time taken). With a passcode they can't. The rest of the spreadsheet is never readable or editable through the URL.
- Progress is also stored on mum's device, so she can play offline; games upload when she's back online.
