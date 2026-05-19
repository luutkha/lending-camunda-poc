# Lending App Documentation

This folder documents the current architecture and runtime behavior of the lending application in this repository.

## Document Map

- [01-overall-architecture.md](D:/Personal/code/camunda-08/poc-2/docs/01-overall-architecture.md): System architecture, runtime building blocks, and major design choices
- [02-end-to-end-flow.md](D:/Personal/code/camunda-08/poc-2/docs/02-end-to-end-flow.md): End-to-end request and workflow flow from login to approval or rejection
- [03-frontend-features.md](D:/Personal/code/camunda-08/poc-2/docs/03-frontend-features.md): Frontend feature logic and page behavior
- [04-backend-features.md](D:/Personal/code/camunda-08/poc-2/docs/04-backend-features.md): Backend feature logic, security checks, and orchestration
- [05-camunda8-workflow.md](D:/Personal/code/camunda-08/poc-2/docs/05-camunda8-workflow.md): BPMN, DMN, job workers, user tasks, and Camunda-side behavior
- [06-api-reference.md](D:/Personal/code/camunda-08/poc-2/docs/06-api-reference.md): Common APIs the frontend calls and common APIs the backend calls
- [07-data-ownership.md](D:/Personal/code/camunda-08/poc-2/docs/07-data-ownership.md): Which layer owns which data and how control is split across the stack

## Important Current-State Notes

- The current authentication model is demo authentication implemented in the Spring Boot backend. It is not a real production identity provider integration.
- The frontend calls Next.js route handlers first. Those handlers act as a browser-safe proxy to the Spring Boot backend.
- The backend uses Camunda 8 mainly through REST APIs exposed by Zeebe, Tasklist, and Operate.
- PostgreSQL is present in the wider stack, but in the current checked-in application code there is no active Spring Data JPA domain model and no business data is being persisted into PostgreSQL by this app.
- The DMN file documents the loan decision rules, but the current runtime also mirrors that decision logic in Java worker code.
