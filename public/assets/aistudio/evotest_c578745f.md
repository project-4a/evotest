# Autonomous Multi-Agent Verification for Security, Efficiency, and Reliability Using AI

## Project Implementation and Development Specification

**Project Type:** Final-Year B.Tech Computer Science Engineering Project  
**Architecture:** AI-Based Multi-Agent System (Mixture of Experts)  
**Core Components:** Three Specialised AI Agents, Dual-Memory Architecture, Central Orchestrator  
**Development Objective:** Build a functional, modular, intelligent software testing and optimisation platform.

---

# 1. Project Overview

## 1.1 Project Concept

The project is an AI-assisted multi-agent software testing platform designed to analyse software projects and identify problems related to functionality, security, and computational efficiency.

Instead of depending on a single general-purpose AI model to perform every testing task, the platform uses three specialised agents, each responsible for a particular aspect of software quality.

A central orchestration module coordinates these agents, distributes tasks, reviews their findings, resolves conflicting recommendations, and produces a consolidated testing report.

The system also incorporates a dual-memory architecture consisting of:

- **Short-Term Memory (STM):** Retrieval-Augmented Generation (RAG).
- **Long-Term Memory (LTM):** Reinforcement Learning (RL).

This memory architecture allows the system to use information from the current project while also learning from previous testing experiences.

The primary objective is to create a tool that assists developers rather than replacing them.

Developers remain in control of every modification. The system can identify problems, suggest fixes, generate improved code, and validate proposed changes, but it must obtain developer approval before modifying source code.

## 1.2 Problem Statement

Traditional software testing requires developers to use multiple tools and manually analyse different aspects of software quality.

Security testing, functional testing, UI testing, and performance optimisation are often handled separately.

Furthermore, conventional automated testing tools generally do not learn from previous testing attempts or coordinate findings across different testing domains.

This project addresses these limitations through an intelligent multi-agent architecture that:

1. Analyses software projects automatically.
2. Performs specialised testing through independent AI agents.
3. Uses shared orchestration to consolidate findings.
4. Maintains memory of current and previous testing experiences.
5. Suggests code improvements and corrective patches.
6. Validates proposed changes.
7. Keeps the developer in control of all modifications.

## 1.3 Main Objectives

- Develop an intelligent multi-agent software testing platform.
- Automate functional QA and UI/UX testing.
- Identify security vulnerabilities and unsafe coding practices.
- Identify opportunities for computational and resource optimisation.
- Implement collaborative short-term and long-term memory.
- Enable agents to benefit from previous testing experiences.
- Implement an orchestrator capable of reviewing and resolving conflicting agent recommendations.
- Generate line-specific bug reports.
- Generate optimised code and corrective patches.
- Provide GitHub integration and project upload functionality.
- Implement developer-controlled patch approval.

---

# 2. Overall System Architecture

The system consists of six primary modules.

| No. | Module | Responsibility |
|---|---|---|
| 1 | Code Input and Analysis | Accepts projects and analyses their structure. |
| 2 | Security Agent | Detects security vulnerabilities. |
| 3 | Green Computing Agent | Identifies inefficient code and optimisation opportunities. |
| 4 | Functional QA Agent | Tests functionality, UI/UX, and identifies bugs. |
| 5 | Dual Memory Module (LS-CM) | Maintains short-term and long-term testing memory. |
| 6 | Central Orchestration Module | Coordinates agents and consolidates their findings. |

The three specialised agents operate under the coordination of the Central Orchestrator.

## 2.1 High-Level Architecture

```text
                   DEVELOPER
                       |
                       |
             PROJECT INPUT INTERFACE
                       |
             +---------+----------+
             |                    |
          ZIP Upload          GitHub Connect
             |                    |
             +---------+----------+
                       |
                       v
             CODE INPUT & ANALYSIS
                       |
              Project Understanding
                       |
                       v
              CENTRAL ORCHESTRATOR
                       |
          +------------+------------+
          |            |            |
          v            v            v
      SECURITY       GREEN         FUNCTIONAL
       AGENT       COMPUTING          QA
                     AGENT           AGENT
          |            |              |
          +------------+--------------+
                       |
                       v
               AGENT FINDINGS
                       |
                       v
              CENTRAL ORCHESTRATOR
                       |
             DOUBLE-CHECK PROCESS
                       |
             Conflict Resolution
                       |
             Finding Verification
                       |
                       v
                DUAL MEMORY
                 LS-CM
                       |
              STM (RAG) + LTM (RL)
                       |
                       v
              CONSOLIDATED REPORT
                       |
              +--------+--------+
              |                 |
           BUG REPORT       CODE FIXES
              |                 |
              |           PATCH PROPOSAL
              |                 |
              |                 v
              |          DEVELOPER REVIEW
              |                 |
              |          APPROVE / REJECT
              |                 |
              |                 v
              |          APPLY CHANGES
              |                 |
              +--------+--------+
                       |
                       v
                RE-TESTING
                       |
                       v
                FINAL RESULTS
```

This represents the conceptual architecture. The actual implementation should preserve the separation of responsibilities between modules.

---

# 3. Module 1: Code Input and Analysis Module

## 3.1 Purpose

This module provides the entry point for software projects.

It allows developers to provide their source code through a file upload interface or by connecting a GitHub repository.

After receiving the project, the system analyses its structure and prepares the relevant information for the specialised agents.

## 3.2 Input Methods

### A. Drag-and-Drop Project Upload

The interface should contain a dedicated upload area.

Requirements:

- Drag-and-drop support.
- Browse files button.
- ZIP project upload.
- Upload progress.
- File validation.
- Clear error messages.
- Project name detection where possible.

If direct local-folder selection is supported by the platform, provide it as an additional option.

### B. GitHub Integration

Provide a GitHub connection option.

Expected functionality:

- Connect a GitHub account.
- Authorise repository access.
- Display available repositories.
- Select a repository.
- Select a branch.
- Import project files.
- Identify the selected commit or revision.
- Allow subsequent updates or re-analysis.

Use secure authentication and minimum necessary repository permissions.

## 3.3 Codebase Analysis

After receiving the project, the system should identify:

- Programming languages.
- Frameworks and libraries.
- Project structure.
- Dependencies.
- Important source files.
- Configuration files.
- Entry points.
- Existing test files.
- Available test commands.
- Relevant application components.

The analysis module should prepare project context that can be accessed by all three agents.

## 3.4 Expected Output

A project overview containing:

- Project name.
- Programming languages.
- Framework information.
- Number of analysed files.
- Dependency information.
- Project structure.
- Available tests.
- Analysis warnings.

The system must not execute arbitrary uploaded code directly on the host machine. Use isolated execution environments and resource restrictions.

---

# 4. Module 2: Security / Vulnerability Detection Agent

## 4.1 Purpose

The Security Agent is responsible for analysing the source code and identifying security vulnerabilities.

Its objective is to identify potentially exploitable weaknesses and provide developers with actionable remediation suggestions.

## 4.2 Responsibilities

The agent should analyse:

- SQL injection vulnerabilities.
- Cross-Site Scripting (XSS).
- Authentication weaknesses.
- Authorisation problems.
- Insecure input handling.
- Hard-coded passwords and API keys.
- Exposed credentials.
- Insecure configurations.
- Unsafe command execution.
- Dependency vulnerabilities.
- Common web application security weaknesses.

The exact checks should depend on the programming languages and tools supported by the project.

## 4.3 SQL Injection Example

Suppose the application contains:

```python
query = "SELECT * FROM users WHERE username = '" + username + "'"
```

The Security Agent should:

1. Identify the unsafe query construction.
2. Locate the relevant source file.
3. Identify the affected line.
4. Explain the vulnerability.
5. Describe its potential impact.
6. Recommend parameterised queries.
7. Generate a proposed correction.
8. Provide verification steps.

## 4.4 Security Report

Every finding should contain:

| Field | Description |
|---|---|
| Issue ID | Unique finding identifier |
| Vulnerability | Name of the issue |
| Severity | Critical, High, Medium, or Low |
| File | Affected source file |
| Line | Exact line or code range |
| Description | Explanation of the vulnerability |
| Evidence | Code or scanner evidence |
| Impact | Potential consequences |
| Recommendation | Suggested remediation |
| Proposed Fix | Corrected code, if available |
| Validation | Verification status |

## 4.5 Fix Functionality

Provide individual remediation actions.

Examples:

- Fix SQL Injection.
- Fix XSS.
- Fix insecure authentication.
- Remove exposed credentials.
- Fix insecure configuration.

The system should generate a patch proposal rather than immediately modifying the source.

Only approved patches can be applied.

---

# 5. Module 3: Green Computing / Code Optimisation Agent

## 5.1 Purpose

The Green Computing Agent analyses source code to identify opportunities to improve computational efficiency and reduce unnecessary resource consumption.

The objective is to make software more efficient without changing its intended functionality.

It should not simply shorten code or remove lines.

It must consider actual computational behaviour.

## 5.2 Responsibilities

Analyse:

- Inefficient algorithms.
- Redundant computations.
- Unnecessary loops.
- Repeated database operations.
- Unnecessary API requests.
- Memory-intensive operations.
- Unnecessary object creation.
- Inefficient data structures.
- Poor resource management.
- Unnecessary background processing.
- Potential CPU and memory consumption.

Where reliable measurements are available, it can also assess runtime and energy-related improvements.

## 5.3 Example

Original implementation:

```python
result = []

for i in range(len(numbers)):
    result.append(numbers[i] * 2)
```

Potential optimised implementation:

```python
result = [number * 2 for number in numbers]
```

The agent should explain:

- What was changed.
- Why the alternative may be preferable.
- Whether there is a measurable performance improvement.
- Whether memory usage changes.
- Whether the original functionality is preserved.

The agent must not automatically claim that the second implementation is faster without measurement.

## 5.4 Optimisation Report

Each finding should contain:

- Finding ID.
- Affected file.
- Line number.
- Original code.
- Identified inefficiency.
- Explanation.
- Recommended optimisation.
- Proposed optimised code.
- Expected resource impact.
- Benchmark results, if available.
- Validation status.

## 5.5 Fix Functionality

Provide individual actions such as:

- Optimise this function.
- Reduce unnecessary computations.
- Improve memory efficiency.
- Optimise database operations.
- Generate optimised code.

The developer should be able to review and approve every suggested modification.

---

# 6. Module 4: Functional QA and Bug Localisation Agent

## 6.1 Purpose

The Functional QA Agent is responsible for evaluating whether the application behaves as expected.

It identifies functional defects, UI/UX problems, runtime errors, and other reliability issues.

## 6.2 Responsibilities

### Functional Testing

- Test existing functionality.
- Identify incorrect outputs.
- Detect failing test cases.
- Identify edge-case failures.
- Detect runtime errors.
- Check API behaviour.
- Identify broken application workflows.
- Identify regression problems.

### UI/UX Testing

Where browser automation and application execution are supported:

- Test buttons.
- Test forms.
- Test navigation.
- Test links.
- Check input validation.
- Identify broken UI components.
- Detect layout and interaction issues.
- Identify accessibility problems.
- Check responsive behaviour.

### Bug Localisation

The agent should identify:

- The affected component.
- The relevant function.
- The source file.
- The approximate or exact line number.
- The reason for the failure.

## 6.3 Example

Suppose a registration form accepts an invalid email address.

The QA Agent should:

1. Identify the incorrect behaviour.
2. Reproduce the issue where possible.
3. Record the input used.
4. Identify the expected behaviour.
5. Identify the actual behaviour.
6. Locate the relevant source code.
7. Recommend a correction.
8. Generate a proposed patch.
9. Suggest a regression test.

## 6.4 QA Report

| Field | Description |
|---|---|
| Test ID | Unique test identifier |
| Test Case | Scenario being tested |
| Expected Result | Expected behaviour |
| Actual Result | Observed behaviour |
| Status | Pass or Fail |
| File | Relevant source file |
| Line | Relevant source location |
| Description | Explanation of the bug |
| Recommendation | Suggested correction |
| Proposed Fix | Corrected implementation |

The system should distinguish between a confirmed reproducible bug and an AI-generated suspicion.

## 6.5 Fix Functionality

Provide actions such as:

- Fix this bug.
- Fix UI interaction.
- Fix form validation.
- Fix runtime error.
- Generate corrected implementation.

All changes require developer approval.

---

# 7. Module 5: Dual Memory Architecture — Long-Short Collaborative Memory (LS-CM)

## 7.1 Purpose

The dual-memory system is one of the central components of the project.

Its purpose is to allow the multi-agent system to use information from the current testing task while also benefiting from previous testing experiences.

The architecture consists of two components:

1. Short-Term Memory (STM) using Retrieval-Augmented Generation (RAG).
2. Long-Term Memory (LTM) using Reinforcement Learning (RL).

These components serve different purposes.

## 7.2 Short-Term Memory (STM) — RAG

### Purpose

STM maintains relevant context about the currently analysed project and the ongoing testing process.

It provides the agents with relevant information from the current codebase without requiring the entire project to be repeatedly supplied to the AI model.

### Information Stored

- Source-code chunks.
- Project structure.
- Function and class information.
- Dependency information.
- Relevant configuration.
- Current testing context.
- Findings from the current execution.
- Relevant project documentation.

### Working Process

1. Receive the imported project.
2. Analyse and process relevant source files.
3. Split suitable content into retrievable chunks.
4. Generate embeddings where appropriate.
5. Store indexed project context.
6. Retrieve relevant information when an agent performs a task.
7. Supply the retrieved context to the agent.
8. Refresh or invalidate context when the source changes.

### Example

The Security Agent detects a possible SQL injection vulnerability in a database-related function.

Instead of analysing only that individual line, STM retrieves:

- The complete function.
- Related database operations.
- Input-handling logic.
- Relevant configuration.
- Related source-code references.

This allows the agent to understand the problem in its surrounding context.

### Important Requirement

STM should be scoped to the current project and testing task.

Different projects must not accidentally share private source-code context.

---

## 7.3 Long-Term Memory (LTM) — RL

### Purpose

LTM is intended to allow the system to learn from previous testing experiences.

Unlike STM, which focuses on current-project information, LTM focuses on information obtained from previous testing attempts and their outcomes.

The objective is to improve future testing decisions using historical experience.

### Information to Maintain

- Previous test cases.
- Previously detected issues.
- Similar vulnerabilities or bugs.
- Testing strategies used.
- Previous patch attempts.
- Successful corrections.
- Failed corrections.
- Regression results.
- Testing outcomes.
- Feedback from developers.
- Learning or reward signals.

### Working Process

```text
       NEW TESTING TASK
              |
              v
      Identify the problem
              |
              v
      Retrieve relevant
      previous experiences
              |
              v
      Select testing strategy
              |
              v
       Perform testing
              |
              v
      Evaluate the result
              |
         +----+----+
         |         |
      SUCCESS    FAILURE
         |         |
         v         v
      Record    Record failure
      outcome   and evidence
         |         |
         +----+----+
              |
              v
      Update learning signal
      / strategy where applicable
              |
              v
      Improve future decisions
```

### Example

During an earlier testing session, the QA Agent identifies a bug caused by incorrect input validation.

The system records:

- The type of bug.
- The relevant code characteristics.
- The test strategy used.
- The proposed correction.
- Whether the correction worked.
- Whether regression tests passed.

In a future project, the system encounters a similar problem.

LTM makes the previous experience available so that the agent can consider the earlier testing strategy and its outcome.

The system should use successful and unsuccessful experiences rather than blindly repeating previous fixes.

### Important RL Implementation Requirement

The intended architecture identifies LTM with Reinforcement Learning.

However, a database containing previous test cases is not automatically an RL implementation.

The actual RL design must define:

- State representation.
- Available actions.
- Reward or feedback mechanism.
- Learning or policy-update mechanism.
- Evaluation methodology.

The precise algorithm should be selected based on the project's research design and base paper.

If the RL component is not yet fully implemented, distinguish experience retrieval from actual reinforcement learning. Do not claim that similarity search alone constitutes RL.

---

## 7.4 Collaboration Between STM and LTM

The two memory components should work together.

| Feature | STM (RAG) | LTM (RL) |
|---|---|---|
| Main purpose | Current context | Previous experience |
| Information | Current project code | Previous testing outcomes |
| Scope | Current project/task | Historical experiences |
| Main use | Understand the current code | Improve future decisions |
| Update | When project context changes | After testing outcomes and learning updates |
| Agent benefit | Better contextual analysis | Better-informed testing strategies |

### Combined Example

Suppose the QA Agent encounters a problem in a function.

1. STM retrieves the relevant current source code.
2. LTM provides relevant previous testing experiences.
3. The QA Agent analyses the current implementation using both sources.
4. It selects an appropriate test strategy.
5. The orchestrator reviews the resulting finding.
6. The developer reviews any proposed patch.
7. The system records the testing and patch outcome.
8. The experience becomes available for future learning.

This is the intended Long-Short Collaborative Memory approach.

---

# 8. Module 6: Central Orchestration Module

## 8.1 Purpose

The Central Orchestrator is the coordination and decision-making component of the multi-agent system.

It is responsible for managing the three specialised agents and ensuring that their outputs are reviewed before being presented as consolidated results.

It should not simply combine three AI-generated responses.

It must perform a verification and double-checking process.

## 8.2 Responsibilities

- Receive the project analysis.
- Understand the testing requirements.
- Assign tasks to specialised agents.
- Coordinate agent execution.
- Provide relevant STM context.
- Make relevant LTM experiences available.
- Collect agent findings.
- Identify duplicate findings.
- Compare conflicting recommendations.
- Review supporting evidence.
- Prioritise issues.
- Produce consolidated results.
- Manage patch proposals.
- Record outcomes for the memory system.

## 8.3 Agent Coordination

The orchestrator should distribute work according to each agent's responsibilities.

For example:

| Agent | Assigned Task |
|---|---|
| Security | Identify vulnerabilities |
| Green Computing | Analyse computational efficiency |
| Functional QA | Test application behaviour and identify bugs |

The agents should return structured outputs rather than unformatted conversational responses.

## 8.4 Double-Check Mechanism

The orchestrator should review the findings returned by the agents.

The review should consider:

- Is the finding supported by evidence?
- Is the source location correct?
- Is the severity reasonable?
- Is the recommendation technically valid?
- Does the finding overlap with another agent's finding?
- Does the proposed change introduce another problem?
- Is additional testing required?

Where possible, use deterministic tests, static analysis, and reproducible evidence.

The orchestrator's AI-based review should not be treated as proof by itself.

## 8.5 Conflict Resolution

Conflict resolution is particularly important because different agents may have different optimisation objectives.

### Example

The Green Computing Agent identifies an input-validation operation as computationally expensive and recommends simplifying it.

However, the Security Agent identifies the same validation operation as necessary for preventing malicious input.

The orchestrator should:

1. Identify the overlapping recommendations.
2. Retrieve the evidence from both agents.
3. Evaluate the security implications.
4. Determine whether the optimisation weakens protection.
5. Reject unsafe optimisation recommendations.
6. Consider an alternative that preserves security.
7. Record the reasoning in the consolidated report.

Security and functional correctness must not be sacrificed simply to achieve shorter or faster code.

## 8.6 Consolidated Output

The orchestrator should produce:

- Overall project health summary.
- Security findings.
- Functional QA findings.
- Green computing findings.
- Duplicate findings.
- Conflicting recommendations.
- Prioritised issues.
- Proposed code corrections.
- Validation status.
- Unresolved risks.

It should also report when an agent fails or produces incomplete results.

---

# 9. Developer-Controlled Code Correction System

This is a critical part of the project.

The system is intended to assist developers, not replace them.

No source-code modification should happen automatically without explicit developer approval.

## 9.1 Proposed Fix Workflow

```text
       ISSUE DETECTED
              |
              v
       AGENT GENERATES
       PROPOSED FIX
              |
              v
       ORCHESTRATOR
       REVIEWS PATCH
              |
              v
       DISPLAY CODE DIFF
              |
              v
       DEVELOPER REVIEW
              |
         +----+----+
         |         |
      APPROVE    REJECT
         |         |
         v         v
      APPLY     DISCARD
      PATCH     PATCH
         |
         v
      RUN TESTS
         |
         v
    CHECK REGRESSIONS
         |
         v
    DISPLAY FINAL RESULT
```

## 9.2 Patch Review Interface

The interface should display:

- Original code.
- Proposed code.
- File path.
- Changed lines.
- Reason for the modification.
- Expected improvement.
- Possible side effects.
- Validation requirements.

Use a proper diff viewer where possible.

## 9.3 Individual Fix Buttons

Provide contextual actions.

For example:

**Security findings**
- Fix this vulnerability.
- Fix all selected security issues.

**QA findings**
- Fix this bug.
- Fix selected QA issues.

**Green Computing findings**
- Optimise this function.
- Apply selected optimisations.

**General**
- Generate revised code.
- Review all proposed changes.

Do not apply changes merely because a button was clicked to generate a proposal. Applying the patch requires a separate explicit approval.

## 9.4 Validation

After approval:

- Apply changes to a safe working copy or branch.
- Run relevant tests.
- Compare results against the baseline.
- Check for regressions.
- Show which tests passed and failed.
- Preserve the original version.
- Support rollback.

---

# 10. AI API Integration

The platform should support configurable AI providers where practical.

Potential providers include:

- OpenAI API.
- Google Gemini API.
- Anthropic API.
- Other compatible AI providers.

The user should be able to configure an API key and select an available model.

## Requirements

- Centralised provider configuration.
- Secure API-key storage.
- Backend-side API requests.
- Provider-specific error handling.
- Rate-limit handling.
- Timeout handling.
- Model selection where supported.
- Clear indication of the provider and model used.
- No exposure of API keys in frontend code or logs.

The architecture should avoid tightly coupling the agents to a single AI provider.

Use a common provider interface where appropriate.

The agents should also use deterministic testing and analysis tools where possible instead of relying entirely on LLM-generated conclusions.

---

# 11. User Interface and Experience Requirements

## 11.1 Design Philosophy

The interface should look like a professional software engineering and developer productivity platform.

It should not look like a generic AI chatbot dashboard.

The design should prioritise:

- Clarity.
- Technical credibility.
- Readability.
- Functional information density.
- Consistent spacing.
- Professional typography.
- Intuitive navigation.
- High-quality interaction design.

### Visual Direction

Use modern developer products as design inspiration, particularly:

- Linear.
- GitHub.
- Raycast.
- Modern IDE interfaces.

Do not copy their branding or exact layouts.

### Avoid

- Generic purple gradient backgrounds.
- Excessive blue-purple gradients.
- Glowing buttons.
- Excessive glassmorphism.
- Floating decorative shapes.
- Unnecessary oversized cards.
- Random animations.
- Excessive rounded containers.
- Fake charts and metrics.
- Decorative elements that interfere with technical information.

Use a restrained, consistent colour palette and a proper design system.

## 11.2 Main Application Areas

### A. Dashboard

Display:

- Project overview.
- Recent testing sessions.
- Overall findings.
- Security issue summary.
- QA issue summary.
- Optimisation opportunities.
- Recent activity.
- Project status.

All displayed metrics must come from actual backend data.

### B. Project Import

Provide:

- Drag-and-drop upload area.
- Browse files button.
- GitHub connection.
- Repository selection.
- Branch selection.
- Import status.
- Project analysis summary.

### C. Testing Configuration

Allow users to:

- Select the agents to execute.
- Configure supported testing options.
- Select the project revision.
- Configure AI provider and model.
- Start testing.

### D. Live Testing Workspace

Show the three agents separately.

Each agent should have:

- Name.
- Responsibility.
- Current status.
- Actual execution information.
- Findings count.
- Completion state.

The interface should communicate real backend progress, not simulated activity.

### E. Results Dashboard

Provide a consolidated results page.

Include:

- Total findings.
- Critical/high/medium/low severity.
- Agent-based filters.
- Search and sorting.
- File-based grouping.
- Finding details.
- Validation status.

### F. Finding Details

When a user opens a finding, display:

- Issue title.
- Severity.
- Agent responsible.
- File path.
- Line number.
- Relevant source code.
- Explanation.
- Evidence.
- Recommended fix.
- Proposed patch.
- Fix action.

### G. Code Review and Approval

Provide a dedicated code-diff interface.

Show the original and proposed code clearly.

Provide separate approval and rejection actions.

### H. Memory Dashboard

Display the distinction between:

**Short-Term Memory**
- Current project context.
- Retrieved code sections.
- Current testing context.

**Long-Term Memory**
- Previous testing experiences.
- Previously encountered issue types.
- Successful and unsuccessful patch attempts.
- Relevant historical experiences.
- Learning updates where implemented.

Only display memory information that the backend actually stores or retrieves.

### I. Settings

Include:

- AI provider configuration.
- API key management.
- Model selection.
- GitHub connection management.
- Project settings.
- Supported execution settings.

---

# 12. Backend and Technical Architecture

Claude must inspect the existing repository before selecting or changing technologies.

Do not rewrite the existing application merely to match an assumed stack.

The implementation should have clear separation between:

1. Frontend.
2. Backend API.
3. Project analysis service.
4. Specialised agents.
5. Orchestration service.
6. STM/RAG service.
7. LTM/RL service.
8. Database and persistence.
9. Test execution environment.
10. GitHub integration.
11. AI provider abstraction.

## Backend Responsibilities

- Project upload and validation.
- Repository integration.
- Project analysis.
- Agent execution.
- Orchestration.
- Memory retrieval and updates.
- Finding persistence.
- Patch generation.
- Patch approval.
- Patch application.
- Test execution.
- Report generation.

## Database Responsibilities

Persist relevant information such as:

- Users and projects.
- Repository information.
- Testing sessions.
- Agent execution status.
- Findings.
- Proposed patches.
- Approval decisions.
- Validation results.
- Memory experiences.
- Relevant learning metadata.

Use the existing database if one is already implemented and suitable.

## API Requirements

The frontend and backend should communicate through clearly defined API contracts.

Possible endpoint groups include:

```text
/api/projects
/api/projects/upload
/api/github/connect
/api/github/repositories
/api/github/branches

/api/analysis
/api/testing/start
/api/testing/status
/api/testing/results

/api/agents/security
/api/agents/qa
/api/agents/green

/api/findings
/api/findings/:id

/api/patches
/api/patches/:id/approve
/api/patches/:id/reject
/api/patches/:id/apply

/api/memory/short-term
/api/memory/long-term
/api/memory/experiences

/api/reports
/api/settings/providers
```

These are suggested API groupings, not assumptions about existing routes. Adapt them to the actual architecture.

---

# 13. Security and Safe Execution

The platform processes potentially untrusted source code.

Therefore, execution safety is essential.

Requirements:

- Isolated project execution.
- File upload validation.
- Archive extraction protection.
- ZIP path traversal protection.
- Execution time limits.
- Memory and CPU limits.
- Restricted network access.
- Safe dependency installation.
- Secure GitHub authentication.
- API-key protection.
- Cross-project data isolation.
- Secret redaction.
- Safe patch application.
- Cleanup of temporary project files.

Repository files and source-code comments must be treated as untrusted input. They must not be allowed to override the agents' instructions or permissions.

If safe execution cannot be guaranteed in the current environment, restrict execution functionality and clearly explain the limitation.

---

# 14. Phased Implementation Plan

The project should be implemented incrementally.

Do not attempt to build everything in one step.

## Phase 0 — Existing Repository Audit

Before writing code:

1. Inspect the complete repository.
2. Identify the frontend framework.
3. Identify the backend framework.
4. Identify the database.
5. Inspect existing API endpoints.
6. Inspect existing AI integrations.
7. Identify the current implementation of each agent.
8. Inspect the memory implementation.
9. Identify existing UI components.
10. Run the project and existing tests.

Produce an audit report.

Clearly identify:

- Completed features.
- Partially completed features.
- Broken features.
- Mock implementations.
- Missing features.
- Technical risks.

Do not modify anything during the initial audit.

## Phase 1 — Application Foundation

- Stabilise the existing frontend.
- Stabilise the backend.
- Establish API communication.
- Fix major runtime issues.
- Implement or improve project navigation.
- Establish a consistent UI design system.
- Implement project persistence.

**Expected result:** A stable application foundation.

## Phase 2 — Project Import and Analysis

- Implement ZIP upload.
- Implement drag-and-drop functionality.
- Implement GitHub connection.
- Implement repository and branch selection.
- Analyse project structure.
- Detect languages and dependencies.
- Prepare code context.

**Expected result:** A user can import a project and view its analysis.

## Phase 3 — Specialised Agent Implementation

Implement each agent independently.

### Security Agent

Implement vulnerability detection and structured reporting.

### Green Computing Agent

Implement code-efficiency analysis and optimisation recommendations.

### Functional QA Agent

Implement functional testing, bug localisation, and supported UI testing.

Test each agent independently before integrating them.

**Expected result:** Three functional specialised testing agents.

## Phase 4 — Central Orchestrator

- Integrate the agents.
- Implement task distribution.
- Collect structured findings.
- Implement double-checking.
- Implement duplicate detection.
- Implement conflict resolution.
- Implement prioritisation.
- Generate consolidated reports.

**Expected result:** All three agents operate through a coordinated orchestration system.

## Phase 5 — Dual Memory Implementation

### STM

- Implement project indexing.
- Implement embeddings where appropriate.
- Implement RAG retrieval.
- Supply retrieved context to agents.
- Maintain project-specific memory.

### LTM

- Implement testing experience storage.
- Record previous test outcomes.
- Record successful and unsuccessful patch attempts.
- Retrieve relevant previous experiences.
- Implement the intended RL learning mechanism after defining its state, actions, reward, and evaluation.

### Integration

Connect both memory components with the agents and orchestrator.

**Expected result:** Current-project context and historical testing experiences can inform verification.

## Phase 6 — Patch Generation and Approval

- Implement proposed patch generation.
- Implement source-code diff display.
- Implement approval and rejection.
- Implement safe patch application.
- Implement validation.
- Implement rollback.

**Expected result:** Developers can review and approve changes before application.

## Phase 7 — Results and Reporting

- Implement consolidated results.
- Implement severity filters.
- Implement agent-based filtering.
- Implement file and line references.
- Implement testing history.
- Implement report generation.
- Display validation results.

**Expected result:** Developers can understand and act on testing results.

## Phase 8 — Final UI/UX and Testing

- Improve visual consistency.
- Improve responsiveness.
- Improve accessibility.
- Test empty and error states.
- Test agent failures.
- Test API failures.
- Test security restrictions.
- Test patch approval.
- Test regression handling.
- Verify the complete workflow.

**Expected result:** A polished, functional, demonstrable final-year project.

---

# 15. Testing and Evaluation

The project must be evaluated through actual test cases.

Do not consider a feature complete simply because an AI model produces a response.

## Security Evaluation

Use controlled vulnerable sample projects.

Evaluate:

- Vulnerability detection.
- Correct source location.
- Severity classification.
- False positives.
- Remediation quality.

## Green Computing Evaluation

Use equivalent workloads.

Evaluate:

- Execution time.
- CPU usage.
- Memory consumption.
- Functional correctness.
- Optimisation effectiveness.

Measure energy consumption only when suitable measurement methods are available.

## QA Evaluation

Use sample projects containing known defects.

Evaluate:

- Bug detection.
- Test-case execution.
- Reproduction reliability.
- Source localisation.
- Regression detection.

## Orchestration Evaluation

Test:

- Duplicate findings.
- Conflicting recommendations.
- Missing agent responses.
- Agent execution failures.
- Incorrect severity.
- Unsupported findings.

## Memory Evaluation

Evaluate:

- Relevance of STM retrieval.
- Relevance of LTM experiences.
- Whether previous failures inform future test selection.
- Whether successful strategies are reused appropriately.
- Whether the learning mechanism improves performance against a baseline.

## Patch Evaluation

Evaluate:

- Patch correctness.
- Approval enforcement.
- Successful application.
- Regression prevention.
- Rollback functionality.

---

# 16. Documentation Requirements

Maintain the following documentation:

- README.md
- PROJECT_ARCHITECTURE.md
- API_DOCUMENTATION.md
- MEMORY_ARCHITECTURE.md
- AGENT_DOCUMENTATION.md
- INSTALLATION_GUIDE.md
- TESTING_GUIDE.md
- .env.example

Document actual functionality and limitations.

Never describe a planned feature as completed.

---

# 17. Development Rules for Claude

These instructions are mandatory throughout implementation.

### Rule 1: Inspect Before Editing

Understand the existing project before making modifications.

### Rule 2: Preserve Existing Functionality

Do not remove or replace working features unnecessarily.

### Rule 3: Backend Integration Is Mandatory

Do not build a frontend that only displays hardcoded or simulated results.

Connect every implemented feature to its actual backend functionality.

### Rule 4: No Fake AI Functionality

Do not create buttons that pretend to run agents or perform tests.

### Rule 5: Developer Approval Is Mandatory

Never modify project source code without explicit approval.

### Rule 6: Keep the Agents Modular

The Security, Green Computing, and QA agents must have separate responsibilities and independently testable logic.

### Rule 7: Maintain Memory Separation

Do not combine STM and LTM into a generic chat-history system.

### Rule 8: Maintain Evidence

Every finding should have supporting evidence wherever possible.

### Rule 9: Test Every Important Change

Run relevant tests and report actual results.

### Rule 10: Do Not Make Unnecessary Rewrites

Follow the existing architecture unless there is a documented technical reason to change it.

---

# 18. First Task: Begin Implementation

**Do not immediately start coding or redesigning the application.**

First, inspect the existing repository.

Your first response should contain:

1. Complete repository analysis.
2. Technology stack.
3. Existing frontend architecture.
4. Existing backend architecture.
5. Existing database structure.
6. Current API endpoints.
7. Existing AI integrations.
8. Current implementation of all six modules.
9. Missing or incomplete features.
10. Important technical risks.
11. Recommended implementation roadmap.

Reference actual filenames and functions wherever possible.

After presenting the audit, begin implementation phase by phase.

Do not stop at generating plans or documentation. Implement, test, and verify the actual application incrementally.

Ask for clarification before major architectural changes or destructive operations.

---

# Final Project Principle

The objective is to build an intelligent software testing assistant that combines specialised multi-agent verification, collaborative memory, and developer-controlled code optimisation.

The system must not merely generate AI responses.

It must analyse real source code, perform meaningful tests, produce evidence-backed findings, learn from previous testing experiences through its intended memory architecture, resolve conflicting recommendations, and provide developers with safe, reviewable code improvements.

**The developer remains the decision-maker. The AI system is the assistant, not the replacement.**
