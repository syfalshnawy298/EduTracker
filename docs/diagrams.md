# EduTracker: requirements and diagrams

## Stakeholders
Admin, Teacher, Parent. External system: WhatsApp.

## Functional requirements
1. The system shall allow staff to record each student's attendance by barcode or manually.
2. The system shall allow staff to mark monthly fees as paid, late or exempt.
3. The system shall allow staff to enter exam scores and alert the parent when a score is below 50%.
4. The system shall allow parents to view only their own children.

## Non-functional requirements
- Security: passwords are stored as bcrypt hashes.
- Security: login and registration are limited to 30 attempts per 15 minutes.
- Reliability: a finalized attendance sheet cannot send its absence alerts twice.

## User stories
- As a teacher, I want to scan a student's barcode, so that attendance is recorded quickly.
- As a teacher, I want to send fee reminders, so that parents pay on time.
- As a parent, I want to get a message when my child is absent, so that I can follow up.
- As an admin, I want to create accounts, so that only authorized people use the system.

## Use case diagram
```plantuml
@startuml
left to right direction
actor Admin
actor Teacher
actor Parent
actor WhatsApp
Admin --|> Teacher
rectangle EduTracker {
  usecase "Record attendance" as A
  usecase "Manage fees" as F
  usecase "Enter exam scores" as E
  usecase "View child report" as R
  usecase "Send notification" as N
  usecase "Create account" as C
}
Teacher --> A
Teacher --> F
Teacher --> E
Parent --> R
Admin --> C
N --> WhatsApp
A ..> N : <<extend>>
E ..> N : <<extend>>
@enduml
```

## Class diagram (domain model: the code itself uses modules, not classes)
```plantuml
@startuml
class Student { +id : string; +name : string; +barcode : string; +parentPhone : string }
class Group { +id : string; +subject : string; +capacity : int; +price : float }
class AttendanceSheet { +date : string; +finalized : bool }
class AttendanceRecord { +status : string; +homework : bool }
class Payment { +month : string; +status : string }
class Exam { +type : string; +date : string; +max : float }
class Score { +score : float }
interface Sender { +send(to, text) }
class OffSender
class MockSender
class CloudSender
Student "0..*" -- "0..*" Group
Group "1" -- "0..*" AttendanceSheet
AttendanceSheet "1" *-- "0..*" AttendanceRecord
Student "1" -- "0..*" AttendanceRecord
Student "1" -- "0..*" Payment
Group "1" -- "0..*" Payment
Group "1" -- "0..*" Exam
Exam "1" *-- "0..*" Score
Student "1" -- "0..*" Score
Sender <|.. OffSender
Sender <|.. MockSender
Sender <|.. CloudSender
@enduml
```

## Sequence diagram: login
```plantuml
@startuml
actor User
participant "Web Page" as Web
participant "Auth Service" as Auth
database Database
User -> Web : submit(login, password, role)
Web -> Auth : login(login, password, role)
Auth -> Database : findByLogin(login)
Database --> Auth : account
alt valid credentials and role
  Auth --> Web : token, user
  Web --> User : dashboard page
else invalid
  Auth --> Web : error
  Web --> User : error message
end
@enduml
```
