# App Store listing: Tenfold: World Tour

Copy each field into App Store Connect → your app → **Distribution** → iOS 1.0 (and **App Information**).

## App Information
- **Name** (30): `Tenfold: World Tour`
- **Subtitle** (30): `Match numbers, collect stamps`
- **Primary category:** Games → **Puzzle**. Secondary: Games → **Board** (optional)
- **Content rights:** No, it does not contain third-party content
- **Age rating:** answer **None / No** to every question → **4+**
  - Contains ads: answer **Yes** where asked (ads are optional rewarded videos)
  - No user-generated content, chat, gambling, contests, web browsing, location sharing or dating
- **Privacy Policy URL:** `https://riot-agencyuk.github.io/number-match-app/privacy-policy.html`

## Version 1.0
- **Promotional text** (170, can change any time without review):
  `Pair equal numbers or ones that make 10, clear the board and earn a passport stamp in every city. New daily puzzle every day, plus weekly events!`
- **Keywords** (100, commas, no spaces; words already in the name are left out):
  `number,match,puzzle,brain,maths,math,logic,numbers,pairs,sum,daily,mind,travel,cities,stamp,relax`
- **Support URL:** `https://riot-agencyuk.github.io/number-match-app/`
- **Marketing URL** (optional): same as Support URL
- **Copyright:** `2026 Juliana Novais`
- **Screenshots:** `store/screenshots/iphone-1.png` … `iphone-6.png` (6.9" iPhone, in order)

### Description (4000)
```
Match numbers. Travel the world.

Tenfold is a relaxing number-matching puzzle with a sense of adventure. Pair two equal numbers, or two numbers that add up to 10, to clear them from the board. Clear the board, finish each city's goals and fly on to the next stop on your World Tour.

HOW TO PLAY
• Tap two numbers that are the same (7 and 7) or that make 10 (3 and 7)
• They can be side by side, above or below, diagonal, or at the end of one row and the start of the next, even with cleared spaces between them
• Out of moves? Add more rows and keep going
• Stuck? Use a hint to spot a pair

A WORLD TOUR OF PUZZLES
• Start in Lisbon and travel through 30 hand-made cities, from Cairo and Tokyo to Rio and Reykjavík
• Every city has 10 levels with different goals: reach a score, collect gems, clear numbers or clear the whole board
• Beat the city's boss level to earn a passport stamp
• Tour II adds new maths rules in every city: differences, products, doubles and more
• Finish both tours and the endless Expeditions begin, with a new city every 10 levels

FRESH EVERY DAY
• A new daily puzzle, getting tougher from Monday to Sunday
• Build your streak for bonus rows, streak freezes and badges
• Weekly events with something new to collect

PLAY YOUR WAY
• Endless mode: clear the board, reach the next stage and see how far you can go
• 🔥 Hard levels for an extra challenge, with bigger rewards
• Bonus points for clearing every 1, every 2, every 3…
• Awards to unlock as you play
• Light and dark themes
• No account needed. Your progress stays on your phone

Ads only play when you choose to watch one, for example to get an extra hint.
```

---

# App Privacy answers

App Store Connect → your app → **App Privacy** → **Get Started**.

The game itself keeps your progress only on the phone and has no accounts or analytics. The only data collected comes from **Google AdMob** (rewarded ads and the Google consent form). These answers follow Google's guidance for the Google Mobile Ads SDK.

**Do you or your third-party partners collect data from this app?** → **Yes, we collect data from this app**

Tick these data types:

| Category | Data type |
|---|---|
| Location | **Coarse Location** |
| Identifiers | **Device ID** |
| Usage Data | **Product Interaction**, **Advertising Data** |
| Diagnostics | **Crash Data**, **Performance Data**, **Other Diagnostic Data** |

Everything else (contact info, health, financial info, contacts, user content, browsing or search history, purchases, sensitive info, other data): **leave unticked**.

For **each** ticked type, answer:

| Data type | Purposes | Linked to the user's identity? | Used for tracking? |
|---|---|---|---|
| Coarse Location | Third-Party Advertising, Analytics | No | No |
| Device ID | Third-Party Advertising, Analytics | No | **Yes** |
| Product Interaction | Third-Party Advertising, Analytics | No | No |
| Advertising Data | Third-Party Advertising, Analytics | No | **Yes** |
| Crash Data | Analytics | No | No |
| Performance Data | Analytics | No | No |
| Other Diagnostic Data | Analytics | No | No |

Your App Store page will then show **Data Used to Track You** (Device ID, Advertising Data) and **Data Not Linked to You** (the rest). That matches the tracking permission prompt the app shows on iPhone.

If you later add the "Remove ads" purchase with RevenueCat, add **Purchases → Purchase History** (App Functionality, not linked, not tracking).
