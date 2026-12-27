# AI-Powered Enterprise Examination & Ultra Proctoring Platform

## 1. Project objective

Act as a senior full-stack software architect, cybersecurity engineer, AI/ML engineer, database architect, UI/UX designer, DevOps engineer and software quality assurance engineer.

Build a complete, production-ready, scalable, secure, multi-tenant online examination platform with advanced AI-assisted proctoring, real-time human supervision, candidate identity verification, examination management, automated evaluation and enterprise analytics.

The application must be a fully functional commercial product, not a prototype, static website or demonstration dashboard.

Every button, navigation item, form, API, dashboard, examination feature and administrative control must work.

Use the temporary product name **ExamSentinel AI**, with configurable business branding.

## 2. Recommended technology stack

### Frontend
- Next.js with TypeScript
- React
- Tailwind CSS
- Shadcn UI
- Framer Motion
- Monaco Editor
- Recharts
- WebRTC
- WebSocket client
- Responsive and accessible UI

### Backend
- Python FastAPI
- REST APIs
- WebSocket server
- SQLAlchemy
- Celery background workers
- Redis
- OpenAPI documentation

### Database and storage
- PostgreSQL
- Redis caching
- S3-compatible object storage
- MinIO for local development
- Encrypted examination recordings
- Automated database backups

### AI and computer vision
- OpenCV
- MediaPipe
- PyTorch
- ONNX Runtime
- Browser-based computer vision where practical
- Voice activity detection
- Face presence detection
- Multiple-person detection
- Head orientation estimation
- Object detection

### Infrastructure
- Docker
- Docker Compose
- Nginx
- GitHub Actions
- Prometheus
- Grafana
- Structured application logging
- Optional Kubernetes deployment for enterprise scaling

Prefer open-source technologies and avoid unnecessary paid API dependencies.

## 3. User roles and permissions

Implement granular role-based access control.

### Super administrator
- Manage the entire platform.
- Manage organizations and subscriptions.
- Configure global security policies.
- Monitor server health.
- Manage storage and usage.
- View platform analytics.
- Manage support tickets.
- Configure feature availability.
- Manage system-wide audit logs.

### Organization administrator
- Manage company branding.
- Create departments and teams.
- Manage candidates, employees and examiners.
- Create and schedule examinations.
- Configure proctoring policies.
- Assign human proctors.
- Publish results.
- Export reports.
- Manage organization-specific settings.

### Examiner
- Create question banks.
- Design examinations.
- Configure marking schemes.
- Review subjective answers.
- Evaluate coding submissions.
- Review candidate performance.

### Live proctor
- Monitor assigned examination sessions.
- View authorized webcam and screen streams.
- Review AI-generated alerts.
- Communicate with candidates.
- Issue warnings.
- Request a session review.
- Pause or terminate sessions when authorized.
- Record reasons for every intervention.

### Candidate
- Register and verify their account.
- View assigned examinations.
- Complete system compatibility checks.
- Complete identity verification.
- Attend examinations.
- Submit answers.
- View permitted results.
- Submit technical support requests.
- Appeal proctoring decisions.

### Auditor
- Read-only access to authorized examination evidence.
- Review examination integrity reports.
- Review administrative actions and audit logs.

## 4. Public-facing business website

Create a premium commercial landing website containing:

- Homepage
- Product overview
- AI proctoring features
- Recruitment assessment solutions
- Educational assessment solutions
- Certification examination solutions
- Pricing
- Enterprise solutions
- Security and privacy
- Documentation
- Frequently asked questions
- Contact sales
- Book a demonstration
- Login
- Registration
- Terms and conditions
- Privacy policy
- Accessibility statement
- System compatibility checker
- Service status page

Use a modern enterprise SaaS design with professional typography, subtle animations, dark and light modes, responsive layouts and configurable branding.

Avoid fake customer testimonials, fabricated certifications and misleading security claims.

## 5. Authentication and account security

Implement:

- Email and password authentication
- Email verification
- OTP authentication
- Two-factor authentication
- Passkey support
- Secure password reset
- Organization-based login
- Optional Google and Microsoft authentication
- Enterprise SSO using SAML or OpenID Connect
- Session management
- Login attempt rate limiting
- Suspicious login notifications
- Account lockout policies
- Device and session history
- Role-based access control
- Organization-level data isolation

Use secure HTTP-only cookies, CSRF protection and appropriately configured token expiration.

Never store plaintext passwords.

## 6. Examination creation system

Create an advanced examination builder with support for:

- Single-answer MCQs
- Multiple-answer MCQs
- True or false questions
- Fill in the blanks
- Short answers
- Long descriptive answers
- Essay questions
- Numerical questions
- Coding questions
- SQL questions
- Matching questions
- Drag-and-drop questions
- Image-based questions
- Audio-based questions
- Video-based questions
- File-upload questions
- Scenario-based questions
- Case-study questions
- Software testing assessments

Allow examiners to configure:

- Examination title
- Description
- Instructions
- Duration
- Start and end date
- Total marks
- Passing marks
- Negative marking
- Partial marking
- Section-wise timers
- Question-wise timers
- Difficulty levels
- Question navigation restrictions
- Question randomization
- Answer option randomization
- Question pools
- Candidate-specific question selection
- Attempt limits
- Retest policies
- Grace periods
- Result publication rules
- Proctoring level
- Allowed resources
- Accessibility accommodations

Include draft, preview, publish, duplicate, archive and version history functionality.

Published examination versions must remain immutable for existing attempts.

## 7. Advanced question bank

Build a centralized question management system.

Features:

- Subject-wise categories
- Topic-wise categories
- Difficulty classification
- Tags
- Question search
- Advanced filters
- Bulk import through CSV and Excel
- Question export
- Duplicate question detection
- Question version history
- Question approval workflow
- Question usage statistics
- Correct answer explanations
- Question performance analytics
- AI-assisted question generation
- AI-assisted question review

AI-generated questions must require examiner approval before publication.

## 8. Candidate pre-examination workflow

Before starting an examination, guide the candidate through a mandatory onboarding process.

### Step 1: Authentication
- Verify candidate account.
- Validate examination invitation.
- Check examination eligibility.

### Step 2: Consent and instructions
- Explain monitoring requirements.
- Clearly disclose webcam, microphone and screen monitoring.
- Display data retention information.
- Explain prohibited activities.
- Obtain explicit consent.
- Provide an accommodation and support pathway.

### Step 3: System compatibility check
- Operating system
- Browser version
- Webcam availability
- Microphone availability
- Screen-sharing compatibility
- Internet connectivity
- Connection stability
- Available examination features
- Fullscreen support
- Optional secure examination browser availability

### Step 4: Webcam calibration
- Check camera resolution.
- Check lighting conditions.
- Confirm that a face is visible.
- Check camera positioning.
- Provide corrective instructions.

### Step 5: Microphone calibration
- Verify microphone permission.
- Check audio input.
- Check excessive background noise.

### Step 6: Identity verification
- Candidate photograph capture with consent.
- Optional identity document verification.
- Optional consent-based face comparison.
- Manual verification alternative.
- Human review of failed verification attempts.

### Step 7: Screen-sharing verification
- Request entire-screen sharing where supported.
- Explain the information being shared.
- Detect when the shared stream stops.
- Confirm that required permissions remain active.

### Step 8: Examination readiness
- Display compatibility results.
- Display examination rules.
- Confirm readiness.
- Enable the Start Examination button.

Do not secretly activate hardware or bypass browser permission requirements.

## 9. Ultra AI proctoring engine

Develop a real-time event-based AI proctoring engine.

### Face presence monitoring
Detect and record:

- Face not visible.
- Candidate leaving the camera frame.
- Camera obstruction.
- Poor lighting.
- Multiple faces visible.
- Prolonged face absence.

### Head orientation monitoring
Estimate:

- Head turning left.
- Head turning right.
- Looking upward.
- Looking downward.
- Repeated or prolonged orientation away from the screen.

Treat head orientation as a low-confidence contextual signal, not proof of cheating.

### Object detection
Detect potentially restricted objects visible within the camera frame:

- Mobile phones
- Additional laptops
- Tablets
- Books
- Printed notes
- Other visible electronic devices

Make prohibited-object categories configurable for each examination.

### Audio monitoring
Detect:

- Voice activity.
- Sustained background conversations.
- Excessive background noise.
- Repeated audio interruptions.
- Microphone disconnection.

Do not identify speakers, infer emotions or claim that background speech proves misconduct.

### Webcam monitoring
Detect:

- Camera disabled.
- Camera disconnected.
- Frozen video frames.
- Black video frames.
- Interrupted webcam stream.
- Major changes in camera position.

### Screen monitoring
Detect supported events including:

- Examination tab losing visibility.
- Window focus changes.
- Fullscreen exit.
- Screen-sharing interruption.
- Browser refresh.
- Examination page navigation.
- Clipboard activity within the examination application.
- Restricted keyboard shortcut attempts within the application.

Record only information necessary for examination integrity.

### Network monitoring
Detect:

- Internet disconnection.
- Reconnection.
- High latency.
- Unstable connections.
- WebSocket interruptions.
- Missing monitoring heartbeats.
- Recording upload failures.

Network problems must be classified separately from potential misconduct.

### Proctoring limitations

A normal website cannot reliably detect every background application, remote desktop session, virtual machine, external monitor or operating-system-level activity.

Do not fabricate these capabilities.

Clearly distinguish browser-supported monitoring from optional native secure-browser functionality.

## 10. Proctoring security levels

Provide configurable examination modes.

### Level 1: Basic
- Examination timer
- Tab visibility monitoring
- Fullscreen monitoring
- Question randomization

### Level 2: Standard
- Basic monitoring
- Webcam monitoring
- Microphone monitoring
- Face presence detection
- Screen-sharing monitoring

### Level 3: Advanced
- Standard monitoring
- AI object detection
- Multiple-person detection
- Identity verification
- Evidence capture
- Real-time alerts

### Level 4: Ultra
- Advanced monitoring
- Live human proctoring
- Continuous authorized screen sharing
- Optional secondary camera
- Optional secure examination browser
- Real-time incident management
- Mandatory post-examination integrity review

Allow organizations to select appropriate monitoring levels based on examination requirements and candidate privacy.

## 11. Optional secondary camera system

Implement a mobile companion web application.

Workflow:

1. Generate a short-lived QR code for the candidate's examination session.
2. Candidate scans the QR code using a mobile device.
3. Candidate explicitly grants camera permission.
4. Mobile device establishes an authenticated WebRTC connection.
5. Candidate positions the camera according to disclosed examination instructions.
6. Proctor receives the authorized secondary camera stream.
7. System monitors connection health.
8. Secondary camera session terminates automatically when the examination ends.

Include reconnection support and manual accommodation alternatives.

## 12. Optional native secure examination browser

Design a separate Windows, macOS and Linux secure examination client using Tauri or Electron, subject to platform capabilities.

Provide:

- Signed application installers
- Dedicated examination mode
- Restricted navigation
- Configurable permitted resources
- Application-level clipboard restrictions
- Controlled examination windows
- Display configuration checks where supported
- Secure communication with the examination server
- Automatic session recovery
- Version verification
- Secure updates

Any operating-system restrictions must use documented platform APIs, explicit permissions and transparent policies.

Do not implement hidden surveillance, keylogging, credential collection, kernel-level monitoring or permanent system modifications.

Restore normal device operation after examination completion.

## 13. Proctoring event classification

Create a configurable event management system.

Example event categories:

- Informational
- Technical issue
- Low-confidence integrity signal
- Medium-confidence integrity signal
- High-priority review required
- Human-confirmed policy violation

Each event must contain:

- Event ID
- Candidate ID
- Examination ID
- Attempt ID
- Event category
- Event type
- Server timestamp
- Duration
- Detection confidence
- Relevant evidence reference
- AI model version
- Human review status
- Reviewer comments
- Resolution history

Implement event deduplication, cooldown periods and configurable detection thresholds.

Do not automatically fail candidates based solely on AI detections.

## 14. Examination integrity scoring

Create a configurable examination integrity assessment system.

Consider:

- Frequency of relevant events
- Duration of events
- Detection confidence
- Corroborating evidence
- Human-reviewed findings
- Examination-specific policies

Provide review priorities such as:

- No significant alerts
- Low review priority
- Moderate review priority
- High review priority
- Human review required

Keep technical failures separate from suspected policy violations.

Do not present an integrity score as a scientifically established probability that a candidate cheated.

Provide explanations for each score and allow authorized reviewers to correct inaccurate findings.

## 15. Live proctoring control center

Create a professional real-time examination monitoring dashboard.

Include:

- Candidate video grid
- Candidate name and examination ID
- Examination progress
- Remaining time
- Webcam connection status
- Microphone connection status
- Screen-sharing status
- Secondary camera status
- Network quality
- Real-time AI alerts
- Candidate search
- Examination filters
- Review-priority filters
- Fullscreen candidate inspection
- Live screen viewing
- Private candidate chat
- Warning management
- Incident escalation
- Pause examination
- Resume examination
- Authorized termination
- Evidence bookmarks
- Proctor notes
- Proctor workload management

Support adaptive video quality and on-demand high-resolution streams to reduce bandwidth consumption.

All proctor actions must be recorded in an audit log.

Require confirmation and a reason for destructive or high-impact actions.

## 16. Candidate examination interface

Create a distraction-free, accessible examination environment.

### Top navigation
- Organization logo
- Examination name
- Candidate ID
- Remaining time
- Connection indicator
- Proctoring status
- Help button

### Question area
- Question number
- Question content
- Answer options
- Rich-text answer editor
- Coding editor when applicable
- Save and Next
- Previous
- Clear Response
- Mark for Review

### Question palette
Display:

- Not visited
- Unanswered
- Answered
- Marked for review
- Answered and marked for review

### Monitoring panel
- Webcam preview
- Microphone status
- Screen-sharing status
- Monitoring notifications
- Private proctor chat

### Examination submission
- Answered question count
- Unanswered question count
- Review question count
- Submission confirmation
- Automatic submission when time expires
- Submission receipt

Prevent accidental data loss.

Use server-authoritative examination timers.

Autosave answers with version numbers and idempotent API requests.

Recover answers following temporary disconnection or browser refresh.

## 17. Coding examination environment

Integrate a secure online coding assessment system.

Support:

- Python
- Java
- JavaScript
- TypeScript
- C
- C++
- C#
- SQL
- Go
- Rust

Features:

- Monaco code editor
- Syntax highlighting
- Custom input
- Code execution
- Public test cases
- Hidden test cases
- Execution time measurement
- Memory usage measurement
- Compilation errors
- Runtime errors
- Partial scoring
- Submission history
- Configurable language restrictions

Execute untrusted code inside strongly isolated sandbox environments.

Enforce:

- CPU limits
- Memory limits
- Execution time limits
- Process limits
- Output limits
- Restricted filesystem access
- Disabled outbound network access by default
- Temporary execution environments
- Automatic cleanup

Never execute candidate-submitted code directly on the main application server.

## 18. Software testing assessment module

Create a dedicated assessment module for hiring software testers.

Support:

- Manual testing questions
- Test scenario writing
- Test case writing
- Defect report submission
- Boundary value analysis
- Equivalence partitioning
- API testing
- SQL validation
- Selenium assessments
- Playwright assessments
- Cypress assessments
- Bug identification challenges
- Interactive defective demonstration applications

Allow examiners to provide a controlled test application containing intentional defects.

Candidates should be able to identify bugs and submit structured defect reports containing:

- Defect title
- Description
- Preconditions
- Steps to reproduce
- Expected result
- Actual result
- Severity
- Priority
- Environment
- Screenshots
- Supporting evidence

Provide rubric-based evaluation and examiner review.

## 19. Automated evaluation engine

Implement:

- Automatic MCQ evaluation
- Multiple-answer evaluation
- Numerical tolerance evaluation
- Negative marking
- Partial marking
- Coding test case evaluation
- SQL result validation
- Section-wise scoring
- Weighted scoring
- Configurable passing criteria
- Manual descriptive answer evaluation
- Rubric-based evaluation
- Optional AI-assisted descriptive answer review

AI-generated evaluation recommendations must be explainable and subject to human review for consequential decisions.

## 20. Post-examination evidence review

Create a synchronized examination review interface.

Include:

- Webcam recording
- Screen recording
- Optional secondary camera recording
- Audio recording where authorized
- Examination event timeline
- AI alert markers
- Candidate answer timestamps
- Proctor warning timestamps
- Technical interruption history
- Evidence bookmarks
- Playback speed controls
- Reviewer comments
- Incident resolution workflow

Reviewers should be able to select an event and navigate directly to the relevant recording timestamp.

Allow authorized reviewers to classify incidents as:

- Confirmed violation
- False positive
- Technical issue
- Permitted activity
- Insufficient evidence
- Requires further review

## 21. Results and reporting

Generate professional candidate performance reports.

Include:

- Candidate details
- Examination details
- Total score
- Percentage
- Section-wise marks
- Correct answers
- Incorrect answers
- Unanswered questions
- Time spent
- Topic-wise performance
- Difficulty-wise performance
- Coding performance
- Examination integrity review status
- Confirmed incidents
- Examiner feedback
- Final result

Provide:

- PDF reports
- CSV exports
- Excel exports
- Bulk result downloads
- Configurable email notifications
- Secure report-sharing links
- Candidate result portal
- Configurable result visibility
- Digital certificates
- Certificate verification pages

Separate academic or technical scores from proctoring findings.

## 22. Enterprise analytics dashboard

Display:

- Total examinations
- Active examinations
- Registered candidates
- Completed attempts
- Examination completion rate
- Pass percentage
- Average examination score
- Average completion time
- Question difficulty statistics
- Question discrimination statistics
- Topic-wise performance
- Candidate dropout rate
- Technical failure rate
- Proctoring alert frequency
- Confirmed incident rate
- False-positive review rate
- Proctor workload
- Storage utilization
- Subscription usage

Provide date filters, organization filters, department filters and downloadable reports.

## 23. Multi-tenant business architecture

Support multiple organizations on the same platform.

Each organization must have:

- Independent data access
- Organization-specific users
- Organization-specific examinations
- Custom logo
- Custom colors
- Custom email templates
- Configurable policies
- Independent subscription
- Usage limits
- Optional custom domain
- Organization-specific analytics

Enforce tenant isolation at both application and database levels.

Test against cross-tenant data leakage.

## 24. Subscription and billing system

Create configurable commercial subscription plans.

### Free trial
- Limited examinations
- Limited candidates
- Basic monitoring

### Professional
- AI-assisted proctoring
- Advanced question types
- Examination analytics
- Downloadable reports

### Business
- Live proctoring
- Multi-user administration
- Custom branding
- Advanced integrations

### Enterprise
- Custom candidate limits
- Enterprise SSO
- Custom retention policies
- API access
- Dedicated deployment options
- Configurable support agreements

Integrate:

- Razorpay for Indian payments
- Stripe for supported international payments
- Subscription management
- Invoice generation
- GST invoice support where applicable
- Coupon codes
- Usage-based billing
- Payment history
- Failed payment recovery
- Subscription cancellation

Verify payment webhooks and implement idempotent payment processing.

Never store raw payment card details.

## 25. Notifications and communication

Implement:

- Examination invitations
- Examination reminders
- Examination schedule changes
- Examination start notifications
- Candidate warnings
- Submission confirmations
- Result publication notifications
- Support notifications
- Subscription renewal notifications

Support:

- Email
- In-app notifications
- Optional SMS
- Optional official WhatsApp Business API integration

Allow organizations to customize notification templates.

## 26. Database architecture

Create normalized database models, indexes, migrations and appropriate relationships for:

- Users
- Organizations
- Roles
- Permissions
- Organization memberships
- Candidates
- Examiners
- Proctors
- Examinations
- Examination versions
- Examination sections
- Question banks
- Questions
- Question versions
- Question options
- Examination assignments
- Examination attempts
- Candidate answers
- Answer revisions
- Proctoring sessions
- Proctoring events
- Evidence files
- Recording segments
- Identity verification records
- Consent records
- Incident reviews
- Proctor actions
- Examination results
- Appeals
- Certificates
- Notifications
- Subscriptions
- Payments
- Invoices
- Audit logs
- Support tickets
- API credentials
- Webhook deliveries

Use foreign keys, unique constraints, transaction management and tenant-aware access policies.

## 27. Cybersecurity requirements

Follow secure software development practices aligned with OWASP guidance.

Implement protection against:

- SQL injection
- Cross-site scripting
- Cross-site request forgery
- Broken access control
- Insecure direct object references
- Server-side request forgery
- Malicious file uploads
- Brute-force attacks
- Session hijacking
- Replay attacks
- API abuse
- Unauthorized recording access
- Cross-tenant data exposure
- Examination answer leakage
- Privilege escalation

Additional requirements:

- HTTPS and secure WebSocket connections
- Encryption at rest
- Secure secrets management
- Signed temporary storage URLs
- File type validation
- Malware scanning for uploads
- Content Security Policy
- API rate limiting
- Dependency vulnerability scanning
- Security headers
- Tamper-evident audit logs
- Automated security testing
- Backup and disaster recovery
- Administrative access auditing

Correct answers must never be included in candidate-facing API responses before authorized result publication.

## 28. Privacy, accessibility and fairness

Design the platform to support applicable privacy and data protection requirements, including India's DPDP framework and GDPR where applicable.

Implement:

- Explicit monitoring consent
- Purpose limitation
- Data minimization
- Configurable retention periods
- Automatic recording deletion
- Candidate data access requests
- Data correction requests
- Data deletion workflows
- Restricted biometric data access
- Candidate appeal mechanisms
- Human review
- Accessibility accommodations
- WCAG 2.2 AA accessibility targets
- Keyboard navigation
- Screen-reader support
- Extra examination time accommodations

Do not infer intelligence, honesty, emotional state, personality, disability or protected characteristics from facial expressions, voice or body movements.

Do not treat ordinary movements, disabilities, assistive technology or poor internet connectivity as automatic misconduct.

Evaluate AI detection accuracy across different lighting conditions, camera qualities and diverse candidate populations.

## 29. Examination resilience

Implement:

- Automatic answer saving
- Examination session recovery
- Temporary offline answer buffering
- Secure reconnection
- Recording upload retries
- Server-side examination timers
- Duplicate submission prevention
- Examination recovery after refresh
- Configurable interruption grace periods
- Recording segment recovery
- Background job retry policies
- Database transaction recovery

Define what happens when:

- Internet disconnects.
- Browser crashes.
- Webcam disconnects.
- Microphone stops working.
- Screen sharing ends.
- Candidate refreshes the page.
- Server restarts.
- Examination time expires.
- Recording storage becomes temporarily unavailable.

Technical failures must not silently erase answers or automatically invalidate examination attempts.

## 30. API and integration system

Provide documented, versioned APIs for:

- Authentication
- Organization management
- Candidate registration
- Examination creation
- Examination assignment
- Examination sessions
- Answer submission
- Proctoring events
- Recording management
- Live monitoring
- Evaluation
- Results
- Reports
- Billing
- Notifications
- Audit logs

Support enterprise integrations with:

- Applicant tracking systems
- Human resource management systems
- Learning management systems
- Recruitment platforms
- LTI-compatible educational platforms
- Enterprise identity providers

Provide webhook signing, retries, API scopes and API key rotation.

## 31. Performance and scalability

Design for horizontal scaling.

Use:

- Redis caching
- Asynchronous background workers
- Database connection pooling
- CDN delivery
- Pagination
- Optimized database queries
- Adaptive video bitrate
- WebRTC SFU architecture
- TURN servers
- Segmented recording uploads
- Load balancing
- Queue-based evaluation
- Object storage lifecycle policies

Target progressive deployment tiers supporting 100, 1,000 and eventually 10,000 concurrent candidates, subject to infrastructure capacity and measured load-testing results.

Do not claim that scalability targets have been achieved without benchmarking.

## 32. Software testing requirements

Act as a senior QA engineer and create a comprehensive testing suite.

Perform:

- Unit testing
- Integration testing
- Smoke testing
- Sanity testing
- System testing
- Regression testing
- API testing
- Database testing
- Compatibility testing
- Usability testing
- Accessibility testing
- Performance testing
- Load testing
- Stress testing
- Security testing
- Recovery testing
- Reliability testing
- User acceptance testing

Use:

- Pytest
- Playwright
- Vitest
- Postman collections
- Locust or k6
- OWASP ZAP
- Accessibility testing tools

Generate:

- Test plan
- Test scenarios
- Test cases
- Requirements traceability matrix
- Defect reports
- Test execution reports
- Security test reports
- Performance test reports
- AI model evaluation reports

Include positive, negative, boundary-value and failure-recovery scenarios.

## 33. UI/UX design requirements

The website must look like a premium enterprise product.

Use:

- Professional dashboard layouts
- Consistent design system
- Modern typography
- Navy, white and configurable accent colors
- Responsive data tables
- Accessible charts
- Smooth transitions
- Skeleton loading states
- Empty states
- Error states
- Confirmation dialogs
- Toast notifications
- Breadcrumb navigation
- Global search
- Advanced filters
- Dark and light modes

Avoid unnecessary gradients, excessive animations, generic placeholder dashboards and nonfunctional UI elements.

The candidate examination interface must prioritize clarity and reliability over decorative effects.

## 34. Deployment requirements

Provide:

- Complete frontend source code
- Complete backend source code
- Database migrations
- AI inference service
- WebRTC configuration
- Background worker configuration
- Dockerfiles
- Docker Compose configuration
- Environment variable templates
- Nginx configuration
- CI/CD pipeline
- Development setup instructions
- Production deployment instructions
- Backup procedures
- Disaster recovery procedures
- API documentation
- Administrator documentation
- Candidate documentation
- Proctor documentation

Support local development on Windows 11 and production deployment on Linux-based cloud servers.

Never hardcode passwords, API keys or production secrets.

## 35. Development phases

### Phase 1: Foundation
- Project architecture
- Database
- Authentication
- Organization management
- Role-based access control

### Phase 2: Examination engine
- Question bank
- Examination builder
- Candidate portal
- Timers
- Answer saving
- Examination submission

### Phase 3: Browser proctoring
- Webcam integration
- Microphone integration
- Screen sharing
- Tab visibility monitoring
- Event logging

### Phase 4: AI proctoring
- Face presence detection
- Multiple-person detection
- Object detection
- Head orientation estimation
- Event classification

### Phase 5: Live supervision
- WebRTC infrastructure
- Live proctor dashboard
- Candidate communication
- Incident management
- Recording infrastructure

### Phase 6: Evaluation
- Automated marking
- Coding sandbox
- Manual evaluation
- Reports
- Evidence review

### Phase 7: Commercial features
- Subscriptions
- Payments
- Branding
- Enterprise integrations
- Analytics

### Phase 8: Optional advanced clients
- Secondary camera
- Native secure examination browser
- Enterprise deployment options

### Phase 9: Production readiness
- Comprehensive testing
- Security assessment
- Accessibility validation
- Performance benchmarking
- Privacy review
- Deployment
- Documentation

## 36. Final acceptance criteria

The project is considered complete only when:

- All implemented features are functional.
- All user roles have correctly enforced permissions.
- Organizations cannot access each other's data.
- Candidates can complete examinations end to end.
- Answers survive supported temporary connection failures.
- Examination timing is controlled by the server.
- Proctoring events are recorded accurately.
- Authorized live streams work.
- Examination recordings can be reviewed.
- Human reviewers can resolve AI alerts.
- Reports and results are generated correctly.
- Billing works in the configured payment environment.
- Sensitive data is protected.
- Accessibility accommodations are supported.
- Automated tests pass.
- Deployment documentation is complete.
- Known limitations are documented.

Do not fabricate completed functionality, test results, AI accuracy, security certifications or compliance status.

## 37. Instructions for the AI development agent

Before writing code:

1. Prepare a complete Software Requirements Specification.
2. Create the system architecture diagram.
3. Create the database ER diagram.
4. Define all user roles and permissions.
5. Prepare the API specification.
6. Create the project folder structure.
7. Define examination and proctoring state machines.
8. Prepare a threat model.
9. Define privacy and data retention policies.
10. Create a phased implementation roadmap.

Then implement the application module by module.

For every module:

- Write production-quality code.
- Include validation and error handling.
- Write automated tests.
- Run the tests.
- Resolve identified defects.
- Document setup and usage.
- Record known limitations.
- Verify integration with existing modules.

Do not generate only a frontend mockup.

Do not use dummy data as a replacement for backend functionality.

Do not leave nonfunctional buttons or incomplete APIs.

Do not claim a feature is complete until its implementation and tests have been verified.

Build a secure, commercially viable, maintainable examination platform suitable for real business operations.