#!/bin/bash

# Script to submit mock feedback to the Escalation Radar API
BASE_URL="${1:-http://localhost:8787}"

echo "🚀 Submitting mock feedback to $BASE_URL"
echo "=========================================="
echo ""

# Check if server is running
if ! curl -s "$BASE_URL/" > /dev/null 2>&1; then
  echo "❌ Error: Server is not running at $BASE_URL"
  echo ""
  echo "Please start the dev server first:"
  echo "  npm run dev"
  echo ""
  exit 1
fi

echo "✅ Server is running!"
echo ""

# Array of feedback items with source, message, and created_at dates spanning 6 months (July-Dec 2025)
# Dates are distributed across 6 months to show time trends
feedback_items=(
  # July 2025 (8 items)
  '{"source": "Support Ticket #1234", "message": "Multiple enterprise customers cannot access their accounts due to authentication failures. Revenue is at risk and they are threatening to cancel.", "created_at": "2025-07-05T10:30:00Z"}'
  '{"source": "Security Team", "message": "Critical security vulnerability detected - user data is being exposed in API responses without proper authentication checks.", "created_at": "2025-07-12T14:20:00Z"}'
  '{"source": "Payment System Alert", "message": "Payment processing is completely down for the past 2 hours. No transactions are going through and customers are unable to complete purchases.", "created_at": "2025-07-18T09:15:00Z"}'
  '{"source": "User Feedback Form", "message": "The search functionality is really slow and sometimes returns no results even when I know the data exists. Makes it frustrating to find what I need.", "created_at": "2025-07-22T16:45:00Z"}'
  '{"source": "Customer Survey", "message": "The dashboard is confusing - I cannot figure out how to export my reports. Spent 30 minutes trying to find the export button.", "created_at": "2025-07-25T11:30:00Z"}'
  '{"source": "App Store Review", "message": "Mobile app crashes whenever I try to upload files larger than 10MB. Need to use desktop version every time which is inconvenient.", "created_at": "2025-07-28T13:20:00Z"}'
  '{"source": "Feature Request Portal", "message": "Feature request: Would be great to have bulk edit capabilities for managing multiple items at once. Currently have to edit them one by one.", "created_at": "2025-07-30T14:10:00Z"}'
  '{"source": "User Feedback Form", "message": "Love the new dark mode feature! It is exactly what we needed and makes working late nights much easier on the eyes.", "created_at": "2025-07-31T10:00:00Z"}'
  
  # August 2025 (9 items)
  '{"source": "Customer Survey", "message": "The onboarding tutorial was really helpful and well-designed. Made it super easy to get started with the platform.", "created_at": "2025-08-03T09:30:00Z"}'
  '{"source": "Support Ticket #5678", "message": "Minor suggestion: Could we add more color themes for the dashboard? The current blue is nice but would love more customization options.", "created_at": "2025-08-07T15:20:00Z"}'
  '{"source": "Jira Ticket #PROJ-123", "message": "Bug: The notification system is broken. Users are not receiving email notifications when they should be. This is affecting our communication with customers.", "created_at": "2025-08-10T11:45:00Z"}'
  '{"source": "Dropbox Integration", "message": "Feature request: It would be amazing if we could sync files directly with Dropbox. Currently have to download and re-upload which is tedious.", "created_at": "2025-08-14T13:30:00Z"}'
  '{"source": "Play Store Review", "message": "This app is terrible! Crashes constantly and the UI is a mess. Uninstalling immediately.", "created_at": "2025-08-18T08:15:00Z"}'
  '{"source": "Email Support", "message": "There is a typo on the login page - it says recieve instead of receive. Quick fix needed.", "created_at": "2025-08-21T16:00:00Z"}'
  '{"source": "Jira Ticket #PROJ-456", "message": "Critical bug: Database connection is timing out randomly. This is causing data loss for some users. Need immediate fix.", "created_at": "2025-08-24T10:30:00Z"}'
  '{"source": "App Store Review", "message": "Amazing app! The new update fixed all the issues I had. Five stars from me!", "created_at": "2025-08-27T14:20:00Z"}'
  '{"source": "Customer Survey", "message": "The customer service team was incredibly helpful when I had an issue. Really appreciate the quick response time.", "created_at": "2025-08-31T12:00:00Z"}'
  
  # September 2025 (8 items)
  '{"source": "Support Ticket #9012", "message": "Feature request: Can we add keyboard shortcuts for power users? Would significantly speed up my workflow.", "created_at": "2025-09-04T09:45:00Z"}'
  '{"source": "Jira Ticket #PROJ-789", "message": "Bug report: The export function is generating corrupted CSV files. Tried multiple times with same result.", "created_at": "2025-09-08T11:30:00Z"}'
  '{"source": "Dropbox Integration", "message": "Love how seamlessly this integrates with Dropbox! Makes file management so much easier.", "created_at": "2025-09-12T15:20:00Z"}'
  '{"source": "Email Support", "message": "The password reset email is not being sent. Tried multiple times but nothing arrives in my inbox.", "created_at": "2025-09-16T10:15:00Z"}'
  '{"source": "Play Store Review", "message": "Good app overall but needs some improvements. The loading times are too long and the interface could be more intuitive.", "created_at": "2025-09-20T13:45:00Z"}'
  '{"source": "Feature Request Portal", "message": "Would love to see a mobile app version. Currently only using the web interface which is limiting.", "created_at": "2025-09-24T14:30:00Z"}'
  '{"source": "Support Ticket #3456", "message": "Small issue: The date picker is showing wrong timezone. Should default to user timezone instead of UTC.", "created_at": "2025-09-27T09:00:00Z"}'
  '{"source": "Jira Ticket #PROJ-234", "message": "Security issue: Passwords are being logged in plain text in the error logs. This is a major security concern.", "created_at": "2025-09-30T16:20:00Z"}'
  
  # October 2025 (9 items)
  '{"source": "App Store Review", "message": "Best productivity app I have used! The features are exactly what I needed and the design is beautiful.", "created_at": "2025-10-03T10:30:00Z"}'
  '{"source": "Customer Survey", "message": "The pricing is a bit high for what you get. Would consider switching if competitors offer better value.", "created_at": "2025-10-07T12:15:00Z"}'
  '{"source": "Dropbox Integration", "message": "Feature request: Can we add support for Google Drive as well? Dropbox is great but would like more options.", "created_at": "2025-10-11T14:45:00Z"}'
  '{"source": "Email Support", "message": "Bug: The search bar is not working on mobile devices. Tapping it does nothing.", "created_at": "2025-10-15T09:20:00Z"}'
  '{"source": "Support Ticket #7890", "message": "The analytics dashboard is showing incorrect numbers. Revenue calculations seem off by about 15%.", "created_at": "2025-10-19T11:30:00Z"}'
  '{"source": "Play Store Review", "message": "App keeps crashing on Android 12. Please fix this as soon as possible. Used to work fine before.", "created_at": "2025-10-23T15:10:00Z"}'
  '{"source": "Jira Ticket #PROJ-567", "message": "Feature request: Add ability to schedule reports to be sent automatically via email on a weekly basis.", "created_at": "2025-10-26T13:00:00Z"}'
  '{"source": "User Feedback Form", "message": "The new update is fantastic! Performance improvements are noticeable and the new features are exactly what I asked for.", "created_at": "2025-10-29T10:45:00Z"}'
  '{"source": "Customer Survey", "message": "Neutral feedback: The product works as advertised but nothing particularly stands out. It does the job.", "created_at": "2025-10-31T14:20:00Z"}'
  
  # November 2025 (8 items)
  '{"source": "App Store Review", "message": "Great app but wish there was a way to customize the dashboard layout. Current layout does not fit my workflow.", "created_at": "2025-11-04T09:30:00Z"}'
  '{"source": "Support Ticket #1122", "message": "Critical: The entire system went down for 30 minutes during peak hours. Lost significant revenue. What happened?", "created_at": "2025-11-08T11:15:00Z"}'
  '{"source": "Dropbox Integration", "message": "Bug: Files uploaded via Dropbox sync are sometimes missing metadata. This breaks our workflow.", "created_at": "2025-11-12T13:45:00Z"}'
  '{"source": "Email Support", "message": "There is a spelling error in the welcome email template. The word recieve should be receive. Easy fix.", "created_at": "2025-11-16T10:20:00Z"}'
  '{"source": "Feature Request Portal", "message": "Would be great to have a dark mode option. Staring at bright screens all day is tiring.", "created_at": "2025-11-20T14:30:00Z"}'
  '{"source": "Jira Ticket #PROJ-890", "message": "The API rate limiting is too aggressive. Our integration is hitting limits constantly and breaking.", "created_at": "2025-11-24T12:00:00Z"}'
  '{"source": "Play Store Review", "message": "Horrible experience. The app deleted all my data after an update. Lost months of work. Avoid this app!", "created_at": "2025-11-27T15:45:00Z"}'
  '{"source": "Customer Survey", "message": "The mobile app is much better than the web version. Great job on the recent improvements!", "created_at": "2025-11-30T09:15:00Z"}'
  
  # December 2025 (8 items)
  '{"source": "Support Ticket #3344", "message": "Feature request: Add support for exporting data in JSON format. Currently only CSV and Excel are available.", "created_at": "2025-12-03T11:30:00Z"}'
  '{"source": "App Store Review", "message": "Love the simplicity of this app. Does exactly what it needs to do without unnecessary complexity.", "created_at": "2025-12-07T14:20:00Z"}'
  '{"source": "Dropbox Integration", "message": "The sync feature is not working properly. Files are not updating in real-time as advertised.", "created_at": "2025-12-11T10:45:00Z"}'
  '{"source": "Jira Ticket #PROJ-111", "message": "Bug: The notification badge count is incorrect. Shows 5 but there are actually 12 unread notifications.", "created_at": "2025-12-15T13:15:00Z"}'
  '{"source": "Email Support", "message": "The email templates could use some improvement. They look outdated compared to modern email standards.", "created_at": "2025-12-19T09:30:00Z"}'
  '{"source": "User Feedback Form", "message": "This is the best tool I have found for managing my projects. The team collaboration features are excellent.", "created_at": "2025-12-23T15:00:00Z"}'
  '{"source": "Feature Request Portal", "message": "Can we add a calendar view? The list view is fine but a calendar would be much more intuitive.", "created_at": "2025-12-27T11:20:00Z"}'
  '{"source": "Support Ticket #5566", "message": "The two-factor authentication setup is confusing. The instructions are not clear and I got stuck halfway through.", "created_at": "2025-12-31T14:45:00Z"}'
  '{"source": "Customer Survey", "message": "Neutral feedback: The product works as advertised but nothing particularly stands out. It does the job."}'
  '{"source": "App Store Review", "message": "Great app but wish there was a way to customize the dashboard layout. Current layout doesn\'t fit my workflow."}'
  '{"source": "Support Ticket #1122", "message": "Critical: The entire system went down for 30 minutes during peak hours. Lost significant revenue. What happened?"}'
  '{"source": "Dropbox Integration", "message": "Bug: Files uploaded via Dropbox sync are sometimes missing metadata. This breaks our workflow."}'
  '{"source": "Email Support", "message": "There is a spelling error in the welcome email template. The word \'recieve\' should be \'receive\'. Easy fix."}'
  '{"source": "Feature Request Portal", "message": "Would be great to have a dark mode option. Staring at bright screens all day is tiring."}'
  '{"source": "Jira Ticket #PROJ-890", "message": "The API rate limiting is too aggressive. Our integration is hitting limits constantly and breaking."}'
  '{"source": "Play Store Review", "message": "Horrible experience. The app deleted all my data after an update. Lost months of work. Avoid this app!"}'
  '{"source": "Customer Survey", "message": "The mobile app is much better than the web version. Great job on the recent improvements!"}'
  '{"source": "Support Ticket #3344", "message": "Feature request: Add support for exporting data in JSON format. Currently only CSV and Excel are available."}'
  '{"source": "App Store Review", "message": "Love the simplicity of this app. Does exactly what it needs to do without unnecessary complexity."}'
  '{"source": "Dropbox Integration", "message": "The sync feature is not working properly. Files are not updating in real-time as advertised."}'
  '{"source": "Jira Ticket #PROJ-111", "message": "Bug: The notification badge count is incorrect. Shows 5 but there are actually 12 unread notifications."}'
  '{"source": "Email Support", "message": "The email templates could use some improvement. They look outdated compared to modern email standards."}'
  '{"source": "User Feedback Form", "message": "This is the best tool I have found for managing my projects. The team collaboration features are excellent."}'
  '{"source": "Feature Request Portal", "message": "Can we add a calendar view? The list view is fine but a calendar would be much more intuitive."}'
  '{"source": "Support Ticket #5566", "message": "The two-factor authentication setup is confusing. The instructions are not clear and I got stuck halfway through."}'
  '{"source": "Play Store Review", "message": "Decent app but the ads are too intrusive. Would pay for ad-free version if available."}'
  '{"source": "Customer Survey", "message": "The customer support response time has improved significantly. Thank you for listening to feedback!"}'
)

# Submit each feedback item
for i in "${!feedback_items[@]}"; do
  feedback="${feedback_items[$i]}"
  item_num=$((i + 1))
  
  echo "[$item_num/50] Submitting feedback..."
  response=$(curl -s -X POST "$BASE_URL/api/feedback" \
    -H "Content-Type: application/json" \
    -d "$feedback")
  
  if [ -z "$response" ]; then
    echo "  ⚠️  Empty response (may be processing...)"

 elif echo "$response" | grep -q '"success":true'; then
    escalation=$(echo "$response" | grep -o '"escalation":"[^"]*"' | cut -d'"' -f4 2>/dev/null || echo "unknown")
    easy_win=$(echo "$response" | grep -o '"easy_win":[^,}]*' | cut -d':' -f2 2>/dev/null || echo "unknown")
    echo "  ✅ Success! Classified as: $escalation (Easy Win: $easy_win)"
  else
    echo "  ❌ Error: ${response:0:100}"
  fi
  
  # Small delay between requests
  sleep 1
done

echo ""
echo "✅ All feedback submitted!"
echo ""
echo "📊 View the dashboard at: $BASE_URL/"
echo ""
