/**
 * Google Apps Script for the "Demo leads" Google Sheet. Free, no server needed.
 * Paste this into the sheet's Extensions > Apps Script editor (see docs/demo-leads.md).
 *
 * Tab "Log": one row per sign-up or return visit (newest at the bottom).
 * Tab "Visitors": one row per person, with their total number of visits.
 */

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var email = String(data.email || "").trim().toLowerCase();
  var facility = String(data.facilityName || "").trim();
  if (!email) return ContentService.createTextOutput("missing email");

  var book = SpreadsheetApp.getActiveSpreadsheet();
  var lock = LockService.getScriptLock();
  lock.waitLock(10000); // two visits at the same moment must not clash

  try {
    var when = new Date(data.at || new Date());

    // 1. Raw log
    var log = book.getSheetByName("Log") || book.insertSheet("Log");
    if (log.getLastRow() === 0) log.appendRow(["When", "Event", "Email", "Facility", "Page"]);
    log.appendRow([when, data.event, email, facility, data.page || ""]);

    // 2. One row per person, with a running visit count
    var people = book.getSheetByName("Visitors") || book.insertSheet("Visitors");
    if (people.getLastRow() === 0) people.appendRow(["Email", "Facility", "First visit", "Last visit", "Visits", "Contacted?"]);
    var emails = people.getRange(1, 1, people.getLastRow(), 1).getValues();
    for (var i = 1; i < emails.length; i++) {
      if (emails[i][0] === email) {
        var row = i + 1;
        people.getRange(row, 4).setValue(when);
        people.getRange(row, 5).setValue(Number(people.getRange(row, 5).getValue()) + 1);
        if (facility && facility !== "Not given") people.getRange(row, 2).setValue(facility);
        return ContentService.createTextOutput("ok");
      }
    }
    people.appendRow([email, facility, when, when, 1, ""]);
    return ContentService.createTextOutput("ok");
  } finally {
    lock.releaseLock();
  }
}
