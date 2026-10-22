# BruinRides

BruinRides helps UCLA students share rides to LAX, Union Station, and home for breaks. Drivers post trips with open seats, riders search and request a spot, and everyone coordinates in one place instead of scattered Facebook, Discord, and group chat threads.

Built for CS 35L at UCLA, Fall 2026.

## Features

**Core**
- Sign up and log in with a `@ucla.edu` or `@g.ucla.edu` email
- Post a trip with route, date, time, seats, price, and notes
- Browse and search upcoming trips by destination and date
- Request a seat, and let drivers accept or decline requests
- A "My Trips" dashboard for trips the user drives and trips they ride

**Planned**
- Real-time group chat for each trip
- Notifications for seat requests and cancellations
- "Looking for a Ride" posts for riders without a car
- Profiles and post-trip ratings
- Stretch goals: map view, cost splitting with Venmo links, calendar export, email reminders

## Tech Stack

| Layer     | Tools                                 |
|-----------|---------------------------------------|
| Frontend  | React (Vite), React Router            |
| Backend   | Node.js, Express (REST API)           |
| Database  | PostgreSQL                            |
| Auth      | bcrypt password hashing, JWT sessions |
| Real-time | Socket.IO                             |

## Getting Started

> Setup steps will change as project grows more and more

```bash
git clone https://github.com/<some-org>/BruinRides.git
cd BruinRides

# backend
cd server
npm install
cp .env.example .env   # we can add the PostgreSQL URL and JWT secret
npm run dev

# frontend (new terminal)
cd client
npm install
npm run dev
```

## Workflow

- Create a feature branch for each user story: `feature/us2-post-trip`
- Open a pull request into `main` / potentially get teammates' review before merging, especially for bigger features
- Track user stories and bugs in GitHub Issues

## Team
Sahil Reddy, Jaivin Phabiani, Shreyam Battacharya, Akhil Byju, Raghav Arul
