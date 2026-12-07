UTeM SPORTS BOOKING - how it fits together

FILES
  index.html    the single page the browser opens
  style.css     all the styling
  app.js        the front end: draws the pages and talks to api.php
  api.php       the back end: reads/writes the MySQL database
  config.php    database login (Laragon default: root, no password)
  database.sql  creates the tables and sample data

FLOW
  browser (app.js) --fetch--> api.php?a=ACTION --SQL--> MySQL (phpMyAdmin)

SETUP (Laragon)
  1. Copy this folder to C:\laragon\www\utem-sports and click Start All.
  2. Open http://localhost/phpmyadmin, choose Import, pick database.sql.
  3. Open http://localhost/utem-sports/
  Logins (password: password): admin@utem.edu.my, ahmad@utem.edu.my

NEW IN THIS VERSION
  images/       UTeM logo and the stadium photo used behind the login page
  Equipment     students borrow gear, admin approves and marks returned
  Faculty       chosen at sign up, shown in admin Users, Bookings and charts
  Announcements admin can attach a picture
