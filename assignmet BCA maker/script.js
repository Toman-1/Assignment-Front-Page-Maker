(function () {
  "use strict";

  // Application settings and page elements.
  const PROFILE_KEY = "iu-bca-assignment-profile-v1";
  const PROFILES_KEY = "iu-bca-assignment-profiles-v1";
  const DISCLAIMER_KEY = "iu-bca-disclaimer-accepted-at-v1";
  const DISCLAIMER_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
  const PROFILE_FIELDS = ["fullName", "enrollmentNumber", "rollNumber", "program", "year", "semester", "group"];
  const PROFILE_MAX_LENGTHS = {
    fullName: 100,
    enrollmentNumber: 40,
    rollNumber: 40,
    program: 40,
    year: 1,
    semester: 1,
    group: 30
  };
  const ACADEMIC_SESSION = "2026-2027";
  const profileForm = document.getElementById("profile-form");
  const savedProfilePrompt = document.getElementById("saved-profile-prompt");
  const savedProfileDetails = document.getElementById("saved-profile-details");
  const profileSummary = document.getElementById("profile-summary");
  const profileSummaryContent = document.getElementById("profile-summary-content");
  const assignmentCard = document.getElementById("assignment-card");
  const assignmentForm = document.getElementById("assignment-form");
  const manualStudentFields = document.getElementById("manual-student-fields");
  const profileMessage = document.getElementById("profile-message");
  const assignmentMessage = document.getElementById("assignment-message");
  const downloadMessage = document.getElementById("download-message");
  const subjectSelectField = document.getElementById("subject-select-field");
  const subjectSelect = assignmentForm.elements.subject;
  const courseNameInput = assignmentForm.elements.courseName;
  const courseCodeInput = assignmentForm.elements.courseCode;
  const subjectNotice = document.getElementById("subject-notice");
  const downloadButton = document.getElementById("download-pdf");
  const docxButton = document.getElementById("download-docx");
  const printButton = document.getElementById("print-page");
  const documentPreview = document.getElementById("document-preview");
  const profileCancelButton = document.getElementById("cancel-profile-edit");
  const savedProfileSelect = document.getElementById("saved-profile-select");
  const disclaimerDialog = document.getElementById("site-disclaimer");
  const disclaimerContent = document.getElementById("disclaimer-content");
  const disclaimerRevoked = document.getElementById("disclaimer-revoked");
  const disclaimerError = document.getElementById("disclaimer-error");
  const views = Array.from(document.querySelectorAll(".app-view"));
  const viewLinks = Array.from(document.querySelectorAll("[data-view-link]"));
  let profile = null;
  let savedProfiles = [];
  let activeProfileId = null;
  let editingProfileId = null;
  let documentReady = false;

  function setMessage(element, message, isError) {
    element.textContent = message;
    element.classList.toggle("error", Boolean(isError));
  }

  function showDisclaimer() {
    if (!disclaimerDialog.open) disclaimerDialog.showModal();
  }

  function hasValidDisclaimerAcceptance() {
    const storedAcceptance = window.localStorage.getItem(DISCLAIMER_KEY);
    if (storedAcceptance === null) return false;
    const acceptedAt = Number(storedAcceptance);
    const now = Date.now();
    if (Number.isFinite(acceptedAt) && acceptedAt <= now && now - acceptedAt < DISCLAIMER_DURATION_MS) {
      return true;
    }
    window.localStorage.removeItem(DISCLAIMER_KEY);
    return false;
  }

  try {
    if (!hasValidDisclaimerAcceptance()) {
      showDisclaimer();
    }
  } catch (error) {
    console.error("Could not read the disclaimer preference:", error);
    showDisclaimer();
  }

  disclaimerDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
  });

  document.getElementById("continue-site").addEventListener("click", () => {
    try {
      window.localStorage.setItem(DISCLAIMER_KEY, String(Date.now()));
    } catch (error) {
      console.error("Could not save the disclaimer preference:", error);
    }
    disclaimerDialog.close();
  });

  document.getElementById("open-site-disclaimer").addEventListener("click", showDisclaimer);

  document.getElementById("revoke-site").addEventListener("click", () => {
    try {
      window.localStorage.removeItem(PROFILE_KEY);
      window.localStorage.removeItem(PROFILES_KEY);
      window.localStorage.removeItem(DISCLAIMER_KEY);
    } catch (error) {
      console.error("Could not clear saved profile data during revocation:", error);
      disclaimerError.textContent = "Saved profiles could not be cleared. Access remains blocked; check this browser's storage settings and try again.";
      disclaimerError.hidden = false;
      return;
    }
    disclaimerContent.hidden = true;
    disclaimerRevoked.hidden = false;
    disclaimerError.hidden = true;
  });

  function showView(viewId, updateLocation = true) {
    const activeView = views.find((view) => view.id === viewId) || views[0];
    if (!activeView) return;
    views.forEach((view) => {
      view.hidden = view !== activeView;
    });
    viewLinks.forEach((link) => {
      if (link.dataset.viewLink === activeView.id) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
    document.getElementById("home-profile-prompt").hidden =
      activeView.id !== "home" || Boolean(profile);
    document.getElementById("home-actions-note").textContent = profile
      ? "Start a new front page or edit the current assignment details."
      : "Enter student details below or choose a saved profile.";
    if (updateLocation && window.location.hash !== `#${activeView.id}`) {
      window.history.pushState(null, "", `#${activeView.id}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  viewLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showView(link.dataset.viewLink);
    });
  });

  function syncViewFromLocation() {
    showView(window.location.hash.slice(1), false);
  }

  window.addEventListener("hashchange", syncViewFromLocation);
  window.addEventListener("popstate", syncViewFromLocation);

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  function isStudentProfile(value) {
    return Boolean(value && typeof value === "object" &&
      PROFILE_FIELDS.every((key) =>
        typeof value[key] === "string" &&
        value[key].trim() &&
        value[key].length <= PROFILE_MAX_LENGTHS[key]
      ) &&
      ["1", "2", "3"].includes(value.year) &&
      semestersForYear(value.year).includes(Number(value.semester)));
  }

  // Load saved profiles and migrate the previous single-profile format.
  function readProfiles() {
    try {
      const savedProfilesValue = window.localStorage.getItem(PROFILES_KEY);
      if (savedProfilesValue) {
        const parsed = JSON.parse(savedProfilesValue);
        const profileIds = new Set();
        if (!Array.isArray(parsed) || parsed.some((entry) => {
          if (!entry || typeof entry.id !== "string" || !entry.id.trim() ||
              entry.id.length > 100 || profileIds.has(entry.id) || !isStudentProfile(entry.details)) {
            return true;
          }
          profileIds.add(entry.id);
          return false;
        })) {
          setMessage(profileMessage, "Saved profiles are incomplete or invalid. Please review or replace the saved profile data.", true);
          return [];
        }
        return parsed;
      }

      const legacyValue = window.localStorage.getItem(PROFILE_KEY);
      if (!legacyValue) return [];
      const legacyProfile = JSON.parse(legacyValue);
      if (!isStudentProfile(legacyProfile)) {
        setMessage(profileMessage, "The saved profile is incomplete or invalid. Please enter your details again.", true);
        return [];
      }
      const migrated = [{ id: createProfileId(), details: legacyProfile }];
      window.localStorage.setItem(PROFILES_KEY, JSON.stringify(migrated));
      window.localStorage.removeItem(PROFILE_KEY);
      return migrated;
    } catch (error) {
      setMessage(profileMessage, "Could not read or migrate saved profiles in this browser. Check your browser storage settings.", true);
      return [];
    }
  }

  function createProfileId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `profile-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function writeProfiles(profiles) {
    try {
      window.localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
      return true;
    } catch (error) {
      setMessage(profileMessage, "Could not save profiles. Check that browser storage is enabled and has available space.", true);
      return false;
    }
  }

  function selectedSavedProfile() {
    return savedProfiles.find((entry) => entry.id === savedProfileSelect.value) || null;
  }

  function renderSavedProfiles(selectedId) {
    savedProfileSelect.replaceChildren();
    savedProfiles.forEach((entry) => {
      const option = new Option(`${entry.details.fullName} · ${entry.details.enrollmentNumber}`, entry.id);
      savedProfileSelect.add(option);
    });
    if (selectedId && savedProfiles.some((entry) => entry.id === selectedId)) {
      savedProfileSelect.value = selectedId;
    } else if (savedProfiles.length) {
      savedProfileSelect.selectedIndex = 0;
    }
    const selected = selectedSavedProfile();
    if (selected) renderProfileDetails(savedProfileDetails, selected.details);
    else savedProfileDetails.replaceChildren();
  }

  function populateProfileForm(details) {
    profileForm.reset();
    PROFILE_FIELDS.forEach((key) => {
      profileForm.elements[key].value = details[key];
    });
    populateSemesterOptions(profileForm.elements.semester, details.year, details.semester, true);
  }

  // Show active profile and assignment form.
  function showProfile(refreshAssignment = false) {
    document.getElementById("home-profile-prompt").hidden = Boolean(profile);
    manualStudentFields.hidden = Boolean(profile);
    manualStudentFields.disabled = Boolean(profile);
    if (!profile) {
      savedProfilePrompt.hidden = !savedProfiles.length || editingProfileId !== null;
      profileSummary.hidden = true;
      profileForm.hidden = savedProfiles.length > 0 && editingProfileId === null;
      assignmentCard.hidden = false;
      populateAssignmentSemesters(assignmentForm.elements.semester.value);
      populateSubjects();
      updatePreview();
      return;
    }

    savedProfilePrompt.hidden = true;
    profileSummary.hidden = false;
    profileForm.hidden = true;
    assignmentCard.hidden = false;
    renderProfileDetails(profileSummaryContent, profile);

    if (refreshAssignment) {
      assignmentForm.reset();
      clearDocumentPreview();
      documentReady = false;
      downloadButton.disabled = true;
      docxButton.disabled = true;
      printButton.disabled = true;
      document.getElementById("document-notice").textContent = "Complete your assignment details to prepare the document.";
      populateAssignmentSemesters(profile.semester);
      populateSubjects();
    }
    updatePreview();
  }

  // Render profile details consistently.
  function renderProfileDetails(container, details) {
    container.replaceChildren();
    const values = [
      ["Name", details.fullName],
      ["Enrollment", details.enrollmentNumber],
      ["Roll", details.rollNumber],
      ["Program", details.program],
      ["Year / semester", `${details.year} / ${details.semester}`],
      ["Group", details.group]
    ];
    values.forEach(([label, value]) => {
      const item = document.createElement("span");
      const strong = document.createElement("strong");
      strong.textContent = `${label}: `;
      item.append(strong, document.createTextNode(value));
      container.append(item);
    });
  }

  // Match each year with its semesters.
  function semestersForYear(year) {
    const firstSemester = (Number(year) - 1) * 2 + 1;
    return [firstSemester, firstSemester + 1].filter((semester) => semester >= 1 && semester <= 6);
  }

  // Fill semester menus and preserve choices.
  function populateSemesterOptions(select, year, selectedSemester, includePlaceholder) {
    const semesters = semestersForYear(year);
    select.replaceChildren();
    if (includePlaceholder) {
      select.add(new Option("Select semester", ""));
    }
    semesters.forEach((semester) => {
      select.add(new Option(`Semester ${semester}`, String(semester)));
    });
    select.value = semesters.includes(Number(selectedSemester)) ? String(selectedSemester) : "";
  }

  function populateAssignmentSemesters(selectedSemester) {
    const select = assignmentForm.elements.semester;
    const year = profile ? profile.year : assignmentForm.elements.studentYear.value;
    if (!year) {
      select.replaceChildren(new Option("Select year first", ""));
      select.disabled = true;
      return;
    }
    select.disabled = false;
    populateSemesterOptions(select, year, selectedSemester, true);
  }

  // Display the saved-profile manager.
  function showSavedProfilePrompt() {
    const wasUsingProfile = Boolean(profile);
    profile = null;
    activeProfileId = null;
    editingProfileId = null;
    if (wasUsingProfile) clearActiveAssignment();
    renderSavedProfiles(savedProfileSelect.value);
    savedProfilePrompt.hidden = !savedProfiles.length;
    profileSummary.hidden = true;
    profileForm.hidden = savedProfiles.length > 0;
    assignmentCard.hidden = true;
    showProfile();
  }

  function clearActiveAssignment() {
    documentReady = false;
    assignmentForm.reset();
    clearDocumentPreview();
    downloadButton.disabled = true;
    docxButton.disabled = true;
    printButton.disabled = true;
    document.getElementById("document-notice").textContent = "Enter student and assignment details to prepare the document.";
    setMessage(downloadMessage, "", false);
  }

  // Delete only the selected profile, leaving other saved profiles untouched.
  function deleteSavedProfile(profileId) {
    const entry = savedProfiles.find((item) => item.id === profileId);
    if (!entry || !window.confirm(`Delete the saved profile for ${entry.details.fullName}?`)) return;
    const remaining = savedProfiles.filter((item) => item.id !== profileId);
    if (!writeProfiles(remaining)) return;
    savedProfiles = remaining;
    if (activeProfileId === profileId) {
      profile = null;
      activeProfileId = null;
      clearActiveAssignment();
    }
    editingProfileId = null;
    profileCancelButton.hidden = true;
    setMessage(profileMessage, "", false);
    if (profile) {
      showProfile();
    } else if (savedProfiles.length) {
      showSavedProfilePrompt();
      showView("saved-profiles");
    } else {
      profileForm.reset();
      profileForm.elements.program.value = "BCA";
      populateSemesterOptions(profileForm.elements.semester, "", "", true);
      showSavedProfilePrompt();
      document.getElementById("home-profile-prompt").hidden = false;
      showView("saved-profiles");
    }
  }

  // Populate valid subjects for selected semester.
  function populateSubjects() {
    const options = semesterSubjects();

    subjectSelect.replaceChildren(new Option("Select a subject", ""));
    options.forEach((subject, index) => {
      const option = new Option(subject.name, String(index));
      subjectSelect.add(option);
    });

    const hasSubjects = options.length > 0;
    subjectSelectField.hidden = !hasSubjects;
    document.getElementById("course-name-field").hidden = hasSubjects;
    document.getElementById("course-code-field").hidden = hasSubjects;
    subjectSelect.required = hasSubjects;
    courseNameInput.required = !hasSubjects;
    courseCodeInput.required = !hasSubjects;
    subjectNotice.hidden = hasSubjects;
    if (!hasSubjects) {
      subjectNotice.textContent = "The official subject list has not been added yet. Enter the course name and code exactly as shown in your syllabus, or add entries to subjects.js to enable subject selection.";
      subjectSelect.value = "";
      courseNameInput.value = "";
      courseCodeInput.value = "";
    } else {
      subjectNotice.textContent = "";
      subjectSelect.value = "";
      courseNameInput.value = "";
      courseCodeInput.value = "";
    }
    updatePreview();
  }

  // Support optional semester-specific subject lists.
  function semesterSubjects() {
    const semester = Number(assignmentForm.elements.semester.value);
    const subjects = Array.isArray(window.BCA_SUBJECTS) ? window.BCA_SUBJECTS : [];
    return subjects.filter((subject) =>
      subject &&
      typeof subject.name === "string" &&
      subject.name.trim() &&
      typeof subject.code === "string" &&
      subject.code.trim() &&
      (subject.semester === undefined || subject.semester === null || Number(subject.semester) === semester)
    );
  }

  // Check all required fields before continuing.
  function validateRequired(form) {
    if (!form.reportValidity()) return false;
    const invalid = Array.from(form.querySelectorAll("input[required], select[required]"))
      .find((field) => !field.matches(":disabled") && !field.value.trim());
    if (invalid) {
      invalid.focus();
      return false;
    }
    return true;
  }

  function selectedSubject() {
    if (subjectSelectField.hidden || subjectSelect.value === "") return null;
    return semesterSubjects()[Number(subjectSelect.value)] || null;
  }

  function courseDetails() {
    const subject = selectedSubject();
    return subject
      ? { name: subject.name.trim(), code: subject.code.trim() }
      : { name: courseNameInput.value.trim(), code: courseCodeInput.value.trim() };
  }

  // Format assignment and year labels.
  function assignmentOrdinal(value) {
    return ["", "FIRST", "SECOND", "THIRD"][Number(value)] || "";
  }

  function ordinal(value) {
    const number = Number(value);
    const remainder = number % 100;
    const suffix = remainder >= 11 && remainder <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th");
    return `${number}${suffix}`;
  }

  // Update every university document field.
  function updatePreview() {
    const student = profile || {
      fullName: assignmentForm.elements.studentFullName.value.trim(),
      enrollmentNumber: assignmentForm.elements.studentEnrollmentNumber.value.trim(),
      rollNumber: assignmentForm.elements.studentRollNumber.value.trim(),
      program: assignmentForm.elements.studentProgram.value.trim(),
      year: assignmentForm.elements.studentYear.value,
      group: assignmentForm.elements.studentGroup.value.trim()
    };
    const assignmentNumber = assignmentForm.elements.assignment.value;
    const semester = assignmentForm.elements.semester.value;
    const course = courseDetails();
    const facultyName = assignmentForm.elements.facultyName.value.trim();
    const designation = assignmentForm.elements.designation.value;

    document.getElementById("doc-assignment-title").textContent = semester
      ? `${assignmentOrdinal(assignmentNumber)}${assignmentNumber ? " " : ""}ASSIGNMENT, ${Number(semester) % 2 ? "ODD" : "EVEN"} SEMESTER`
      : "ASSIGNMENT FRONT PAGE";
    document.getElementById("doc-course-name").textContent = course.name;
    document.getElementById("doc-course-code").textContent = course.code;
    document.getElementById("doc-student-name").textContent = student.fullName ? `Name: ${student.fullName}` : "";
    document.getElementById("doc-enrollment").textContent = student.enrollmentNumber ? `Enrollment No: ${student.enrollmentNumber}` : "";
    document.getElementById("doc-roll").textContent = student.rollNumber ? `Roll Number: ${student.rollNumber}` : "";
    document.getElementById("doc-program").textContent = student.program ? `Program: ${student.program}` : "";
    document.getElementById("doc-year-semester").textContent = student.year && semester
      ? `Year/Semester: ${ordinal(student.year)}/${ordinal(semester)}`
      : "";
    document.getElementById("doc-group").textContent = student.group ? `Group: ${student.group}` : "";
    document.getElementById("doc-faculty-name").textContent = facultyName;
    document.getElementById("doc-designation").textContent = designation ? `(${designation})` : "";
    document.querySelector(".doc-session").textContent = `SESSION: ${ACADEMIC_SESSION}`;
  }

  // Remove details from the blank preview.
  function clearDocumentPreview() {
    [
      "doc-course-name",
      "doc-course-code",
      "doc-student-name",
      "doc-enrollment",
      "doc-roll",
      "doc-program",
      "doc-year-semester",
      "doc-group",
      "doc-faculty-name",
      "doc-designation"
    ].forEach((id) => {
      document.getElementById(id).textContent = "";
    });
    document.getElementById("doc-assignment-title").textContent = "ASSIGNMENT, ODD SEMESTER";
  }

  // Restore saved profiles and present their local profile selector.
  savedProfiles = readProfiles();
  renderSavedProfiles();
  populateSemesterOptions(profileForm.elements.semester, "", "", true);
  if (savedProfiles.length) {
    showSavedProfilePrompt();
  } else {
    showProfile();
  }
  showView(window.location.hash.slice(1) || "home", false);

  savedProfileSelect.addEventListener("change", () => {
    const selected = selectedSavedProfile();
    if (selected) renderProfileDetails(savedProfileDetails, selected.details);
  });

  document.getElementById("use-saved-profile").addEventListener("click", () => {
    const selected = selectedSavedProfile();
    if (!selected) return;
    profile = selected.details;
    activeProfileId = selected.id;
    editingProfileId = null;
    showProfile(true);
    showView("home");
    setMessage(profileMessage, "", false);
  });

  document.getElementById("edit-saved-profile").addEventListener("click", () => {
    const selected = selectedSavedProfile();
    if (!selected) return;
    profile = null;
    activeProfileId = null;
    editingProfileId = selected.id;
    populateProfileForm(selected.details);
    savedProfilePrompt.hidden = true;
    profileForm.hidden = false;
    profileCancelButton.hidden = false;
    setMessage(profileMessage, "", false);
  });

  function startNewProfile() {
    editingProfileId = null;
    profileForm.reset();
    profileForm.elements.program.value = "BCA";
    populateSemesterOptions(profileForm.elements.semester, "", "", true);
    savedProfilePrompt.hidden = true;
    profileSummary.hidden = true;
    profileForm.hidden = false;
    assignmentCard.hidden = true;
    profileCancelButton.hidden = false;
    setMessage(profileMessage, "", false);
    showView("saved-profiles");
  }

  document.getElementById("add-saved-profile").addEventListener("click", startNewProfile);
  document.getElementById("add-profile").addEventListener("click", startNewProfile);
  document.getElementById("clear-saved-profile").addEventListener("click", () => {
    const selected = selectedSavedProfile();
    if (selected) deleteSavedProfile(selected.id);
  });
  document.getElementById("switch-profile").addEventListener("click", showSavedProfilePrompt);

  // Match semester choices to selected year.
  profileForm.elements.year.addEventListener("change", () => {
    populateSemesterOptions(profileForm.elements.semester, profileForm.elements.year.value, "", true);
  });

  populateSemesterOptions(profileForm.elements.semester, profileForm.elements.year.value, "", true);

  // Validate and save the student profile.
  profileForm.addEventListener("submit", (event) => {
    event.preventDefault();
    setMessage(profileMessage, "", false);
    if (!validateRequired(profileForm)) return;
    const formData = new FormData(profileForm);
    const nextProfile = Object.fromEntries(formData.entries());
    if (!semestersForYear(nextProfile.year).includes(Number(nextProfile.semester))) {
      setMessage(profileMessage, "Choose one of the semesters available for the selected year.", true);
      return;
    }
    const profileId = editingProfileId || createProfileId();
    const nextProfiles = editingProfileId
      ? savedProfiles.map((entry) => entry.id === editingProfileId
        ? { id: entry.id, details: nextProfile }
        : entry)
      : [...savedProfiles, { id: profileId, details: nextProfile }];
    if (!writeProfiles(nextProfiles)) return;
    const profileChanged = !profile || PROFILE_FIELDS.some((key) => profile[key] !== nextProfile[key]);
    const refreshAssignment = !profile || activeProfileId !== profileId ||
      profile.year !== nextProfile.year || profile.semester !== nextProfile.semester;
    savedProfiles = nextProfiles;
    profile = nextProfile;
    activeProfileId = profileId;
    editingProfileId = null;
    renderSavedProfiles(profileId);
    if (profileChanged) {
      documentReady = false;
      downloadButton.disabled = true;
      docxButton.disabled = true;
      printButton.disabled = true;
      document.getElementById("document-notice").textContent =
        "Student details changed. Preview the front page again before downloading or printing.";
    }
    setMessage(profileMessage, "", false);
    profileCancelButton.hidden = true;
    showProfile(refreshAssignment);
    showView("home");
  });

  // Edit or cancel profile changes.
  document.getElementById("edit-profile").addEventListener("click", () => {
    editingProfileId = activeProfileId;
    populateProfileForm(profile);
    profileForm.hidden = false;
    profileSummary.hidden = true;
    profileCancelButton.hidden = false;
    setMessage(profileMessage, "", false);
  });

  profileCancelButton.addEventListener("click", () => {
    setMessage(profileMessage, "", false);
    profileCancelButton.hidden = true;
    if (profile) {
      editingProfileId = null;
      showProfile();
    } else {
      editingProfileId = null;
      showSavedProfilePrompt();
      showView(savedProfiles.length ? "saved-profiles" : "home");
    }
  });

  document.getElementById("reset-profile").addEventListener("click", () => {
    if (activeProfileId) deleteSavedProfile(activeProfileId);
  });

  // Keep the preview synchronized with inputs.
  assignmentForm.elements.semester.addEventListener("change", populateSubjects);

  subjectSelect.addEventListener("change", () => {
    const subject = selectedSubject();
    if (subject) {
      courseNameInput.value = subject.name;
      courseCodeInput.value = subject.code;
    }
    updatePreview();
  });

  function markPreviewStale() {
    documentReady = false;
    downloadButton.disabled = true;
    docxButton.disabled = true;
    printButton.disabled = true;
    setMessage(downloadMessage, "", false);
    document.getElementById("document-notice").textContent = "Assignment details changed. Preview the front page again before downloading or printing.";
    updatePreview();
  }

  document.getElementById("create-front-page").addEventListener("click", () => {
    assignmentForm.reset();
    populateAssignmentSemesters(profile ? profile.semester : "");
    populateSubjects();
    setMessage(assignmentMessage, "", false);
    markPreviewStale();
    document.getElementById("document-notice").textContent =
      profile
        ? "Enter assignment details, then preview your new front page."
        : "Enter student and assignment details, then preview your front page.";
    assignmentCard.scrollIntoView({ behavior: "smooth", block: "start" });
    (profile ? assignmentForm.elements.assignment : assignmentForm.elements.studentFullName)
      .focus({ preventScroll: true });
  });

  document.getElementById("edit-front-page").addEventListener("click", () => {
    setMessage(assignmentMessage, "", false);
    assignmentCard.scrollIntoView({ behavior: "smooth", block: "start" });
    (profile ? assignmentForm.elements.assignment : assignmentForm.elements.studentFullName)
      .focus({ preventScroll: true });
  });

  assignmentForm.elements.studentYear.addEventListener("change", () => {
    if (profile) return;
    populateAssignmentSemesters("");
    populateSubjects();
  });

  assignmentForm.addEventListener("input", markPreviewStale);
  assignmentForm.addEventListener("change", markPreviewStale);
  // Validate assignment details before previewing.
  assignmentForm.addEventListener("submit", (event) => {
    event.preventDefault();
    setMessage(assignmentMessage, "", false);
    if (!validateRequired(assignmentForm)) return;
    const course = courseDetails();
    if (!course.name || !course.code) {
      setMessage(assignmentMessage, "Enter a course name and course code to continue.", true);
      return;
    }
    documentReady = true;
    updatePreview();
    downloadButton.disabled = false;
    docxButton.disabled = false;
    printButton.disabled = false;
    document.getElementById("document-notice").textContent = "Preview is ready. Check the details, then download or print your A4 front page.";
  });

  // Generate and download the A4 PDF.
  downloadButton.addEventListener("click", async () => {
    setMessage(downloadMessage, "", false);
    const pdfLibrary = window.jspdf && window.jspdf.jsPDF;
    if (!documentReady) {
      setMessage(downloadMessage, "Preview the front page before downloading.", true);
      return;
    }
    if (!pdfLibrary || !window.FrontPageExport) {
      setMessage(downloadMessage, "The PDF tools could not be loaded. Check your internet connection, then reload the page.", true);
      return;
    }
    downloadButton.disabled = true;
    setMessage(downloadMessage, "Preparing your sharp PDF…", false);
    try {
      const pdf = window.FrontPageExport.createPdf(pdfLibrary);
      downloadBlob(pdf.output("blob"), window.FrontPageExport.fileName("pdf"));
      setMessage(downloadMessage, "Your sharp, print-ready PDF has been downloaded.", false);
    } catch (error) {
      console.error("PDF generation failed:", error);
      setMessage(downloadMessage, "The PDF could not be generated. Please try again or use the Print button.", true);
    } finally {
      downloadButton.disabled = !documentReady;
    }
  });

  // Generate and download an editable Word file.
  docxButton.addEventListener("click", async () => {
    setMessage(downloadMessage, "", false);
    if (!documentReady) {
      setMessage(downloadMessage, "Preview the front page before downloading.", true);
      return;
    }
    if (!window.docx || !window.FrontPageExport) {
      setMessage(downloadMessage, "The Word export library could not be loaded. Check your internet connection, then reload the page.", true);
      return;
    }
    docxButton.disabled = true;
    setMessage(downloadMessage, "Preparing your editable Word document…", false);
    try {
      const logo = window.FrontPageExport.getLogoData();
      const wordDocument = window.FrontPageExport.createDocx(window.docx, logo);
      const blob = await window.docx.Packer.toBlob(wordDocument);
      downloadBlob(blob, window.FrontPageExport.fileName("docx"));
      setMessage(downloadMessage, "Your editable Word document has been downloaded.", false);
    } catch (error) {
      console.error("Word document generation failed:", error);
      setMessage(downloadMessage, "The Word document could not be generated. Please try again.", true);
    } finally {
      docxButton.disabled = !documentReady;
    }
  });

  // Print only the completed university page.
  printButton.addEventListener("click", () => {
    if (!documentReady) {
      setMessage(downloadMessage, "Preview the front page before printing.", true);
      return;
    }
    window.print();
  });
})();
