Product Requirements Document (PRD): Real-Time Property Rental, Maintenance & Amenity Management Platform
1. Problem Statement
What problem does this solve? Multi-unit residential properties rely on fragmented chats, phone calls, and manual spreadsheets to handle daily maintenance repairs and shared amenity reservations. This leads to lost repair requests, unclear ticket statuses, and overlapping amenity bookings.

Who experiences this problem? Tenants living in multi-unit complexes, property managers/owners coordinating operations and occupancy, and designated maintenance staff executing repairs.

Why does this problem matter now? As residential communities grow to 20–150 units, manual coordination breaks down quickly—creating repair delays, tenant frustration, and schedule clashes over shared spaces. A focused, mobile-responsive web system brings immediate visibility and accountability without enterprise bloat.

2. Target User
Primary Users:

Tenants (Mobile-First Portal): Residents in 20–150 unit apartment complexes or gated societies who submit frequent household repair tickets (plumbing, electrical, appliance issues) and book shared amenities.

Property Managers & Owners (Operations Dashboard): Decision-makers and operators who triage maintenance tickets, assign or track progress, monitor unit/occupancy context, and oversee amenity schedules.

Maintenance Staff (Execution Role): Assigned technicians or staff who update ticket progress through clear states (Pending → In Progress → Completed).

Goals: Log issues with photo proof in seconds, see live status changes without chasing updates, triage incoming tickets fast, and reserve shared amenities with zero double-bookings.

Frustrations: Unanswered messages, zero visibility into whether a technician is assigned or done, double-booked community rooms/courts, and clunky enterprise software packed with accounting/leasing menus they do not need.

Behaviors: Tenants check phones on the go and expect quick, simple actions; managers want clean status boards and calendar/schedule clarity; all roles benefit from a streamlined three-area structure inspired by MyGate's resident simplicity rather than AppFolio or Buildium's heavy enterprise suites.

3. Core Features (MVP Only)
Role-Based Authentication & Access Control: Supports email/password sign-in and Google OAuth with role-based permissions for Tenant, Property Manager / Owner, and Maintenance Staff.

Real-Time Maintenance Ticket Tracking (Must-Win v1 Core): Allows tenants to create maintenance requests with issue descriptions, property/unit context, and Cloudinary photo attachments, while moving tickets cleanly across Pending → In Progress → Completed with near-real-time updates via 15–30 second polling, tab-focus refresh, and post-action sync.

Conflict-Free Amenity Availability & Slot Booking: Displays amenity availability by date and time window with check-in/check-out timings and overlap validation to prevent double bookings across shared spaces.

Role-Based Status Dashboards: Provides a mobile-first tenant view for personal tickets and bookings alongside a high-visibility manager/owner board/overview to triage requests, track resolution progress, and monitor occupancy/amenity usage.

Nice to Have (Post-v1 / v1.1+):

WebSocket push/live streaming upgrade (replacing or supplementing polling).

Online rent collection and payment gateways.

Native iOS and Android apps.

AI predictive maintenance and smart IoT device integrations.

4. Out of Scope
Native mobile applications (iOS / Android) in v1.

Online rental payment processing and invoicing/accounting ledgers.

AI-based predictive maintenance or automated diagnostics.

Smart property IoT hardware integrations.

Complex multi-layered leasing, legal, or enterprise accounting workflows.

5. Success Metrics
Maintenance Resolution Time: Average ticket resolution time of 48 hours or less (with ≥ 90% request completion rate).

Amenity Booking Integrity: 0 double-booking conflicts across scheduled amenity slots.

System Responsiveness: API and UI response times 2 seconds or less, paired with near-real-time status freshness via polling/focus refresh.

User Adoption & Satisfaction: 4.0 out of 5 or higher user satisfaction score across tenants and property managers.

6. Technical Assumptions
Platform: Responsive web application (mobile-first views for tenants; desktop/tablet-friendly views for managers and staff).

Tech Stack:

Frontend: React (or Next.js) with TypeScript and Tailwind CSS.

Backend: Node.js with Express.js using a modular REST architecture ready for future real-time expansion.

Database: MongoDB with Mongoose (modeling Users, Properties, MaintenanceRequests, Amenities, and AmenityBookings).

AI Coding Tool: Antigravity as the primary AI coding environment.

Integrations & Services:

Authentication via Email/Password + Google OAuth.

Image storage via Cloudinary for maintenance issue photos.

Near-real-time updates via 15–30 second polling, refresh on window/tab focus, and immediate refresh after mutations (WebSockets deferred to v1.1).