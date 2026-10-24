# Clinic Reservation System

A full-stack clinic appointment booking app with a weekly/monthly availability
summary matrix.

- **Backend:** Java 21, Spring Boot 3.4, Spring Data JPA, Spring Security (Basic auth), H2 in-memory database, Lombok
- **Frontend:** React 18, TypeScript, Vite, Axios, [Agriculture Design System](https://design-system.agriculture.gov.au) (`@ag.ds-next/react`)

## Features

- Book 30-minute consultation slots with three seeded clinicians (Mon-Fri standard sessions)
- Server-side guard rails: slot must sit inside a doctor's standard availability window, cannot be in the past, and cannot overlap an existing reservation (409 on conflict)
- Weekly and monthly summary availability report matrix - one row per doctor / date / session window, flagged `Available` or `Reserved`, filterable per clinician
- Basic authentication; patient identity taken from the logged-in principal

## Prerequisites

| Tool    | Version                                                        |
| ------- | -------------------------------------------------------------- |
| JDK     | **21** (the pinned Lombok cannot compile on JDK 24+/25)         |
| Maven   | 3.9+                                                           |
| Node.js | 20+                                                            |

## Running the backend

```powershell
cd backend
# Point Java at JDK 21 if it is not your default:
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
mvn spring-boot:run
```

Runs on <http://localhost:8080>. The H2 console is at
<http://localhost:8080/h2-console> (JDBC URL `jdbc:h2:mem:clinicdb`, user `sa`,
blank password). The database is in-memory and re-seeds on every restart:
3 doctors, each with Monday-Friday availability windows.

## Running the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api/*` to the backend on port 8080.

## Demo accounts

| Username | Password   | Roles           |
| -------- | ---------- | --------------- |
| patient  | password   | PATIENT         |
| admin    | admin123   | ADMIN, PATIENT  |

## API overview

| Method | Path                                | Description                                    |
| ------ | ----------------------------------- | ---------------------------------------------- |
| GET    | `/doctors`                          | List clinicians                                |
| GET    | `/doctors/{id}/availabilities`      | Weekly availability windows for a clinician    |
| POST   | `/reservations`                     | Book a slot (authenticated patient principal)  |
| GET    | `/reports?timeframe=WEEKLY\|MONTHLY`| Availability matrix; optional `doctorId`, `fromDate` |

Errors are returned as `{ "message": "..." }` with `404` (not found),
`409` (slot conflict) and `400` (validation) statuses.

```bash
curl -u patient:password http://localhost:8080/doctors

curl -u patient:password -X POST http://localhost:8080/reservations \
  -H 'Content-Type: application/json' \
  -d '{"doctorId":1,"reservationDate":"2026-11-02","startTime":"09:00","endTime":"09:30","consultationDetails":"Annual checkup"}'

curl -u patient:password 'http://localhost:8080/reports?timeframe=MONTHLY&doctorId=1'
```

## Project structure

```text
backend/     Spring Boot app (com.example.clinic: config, model, repository, dto,
             exception, service, controller)
frontend/    Vite + React app (src: api.ts, types.ts, main.tsx, App.tsx)
```

## Notes

- Seed data is wiped on every backend restart (in-memory H2, `create-drop`).
- The booking UI derives 30-minute slots from the selected doctor's availability
  for the chosen date's weekday; weekends show no sessions.
