# Pizza-Man 🍕

A retro 8-bit maze-chase game made with React for iPhone. You play a pizza with a slice missing. Run from five toppings, eat the crumbs, and grab a tomato to turn the tables.

## The toppings
| Topping | Nickname | Behaviour |
|---|---|---|
| Pepperoni | "Spicy" | Comes straight for you and speeds up when few crumbs are left |
| Olive | "Pitty" | Heads for a spot 4 tiles ahead of you |
| Mushroom | "Fungi" | Works with Pepperoni to trap you from both sides |
| Anchovy | "Salty" | Chases you when far away and backs off when close |
| Pineapple | "Sneaky" | Comes up behind you |

## Controls
- **iPhone:** swipe anywhere on the screen, or use the on-screen D-pad. Tap to start.
- **Keyboard:** arrow keys or WASD to move, Enter to start, P to pause, M to mute.

Tip: in Safari, tap Share → **Add to Home Screen** to play full-screen.

## Develop
```bash
npm install
npm run dev
```

## Deploy to GitHub Pages
1. Create a repo called **`pizza-man`** and push this project to `main`.
2. In the repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. The included workflow builds and publishes the game to `https://<your-username>.github.io/pizza-man/`.

All graphics are drawn in code as pixel sprites. All sounds come from a Web Audio synthesiser, so there are no image or audio files.
