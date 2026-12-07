-- UTeM Sports Booking database. Import this in phpMyAdmin (drop the old utem_sports database first).
CREATE DATABASE IF NOT EXISTS utem_sports CHARACTER SET utf8mb4;
USE utem_sports;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80),
  email VARCHAR(100) UNIQUE,
  password VARCHAR(255),
  faculty VARCHAR(120) DEFAULT 'Staff',
  role ENUM('student','admin') DEFAULT 'student',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Facilities are free for UTeM, so there is no price column anymore
CREATE TABLE courts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80),
  type VARCHAR(30),
  category VARCHAR(50),
  capacity INT,
  location VARCHAR(80),
  status ENUM('active','maintenance') DEFAULT 'active'
);

CREATE TABLE bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT, court_id INT, book_date DATE, start_time TIME, end_time TIME,
  status ENUM('pending','confirmed','rejected','cancelled') DEFAULT 'pending',
  rating TINYINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (court_id) REFERENCES courts(id)
);

-- image holds the picture as text (base64), so no upload folder is needed
CREATE TABLE announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(150), body TEXT, category VARCHAR(30), event_date DATE NULL,
  image MEDIUMTEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Equipment students can borrow
CREATE TABLE equipment (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80), sport VARCHAR(30), category VARCHAR(50), total_qty INT
);
CREATE TABLE loans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT, equipment_id INT, qty INT, borrow_date DATE, return_date DATE,
  status ENUM('pending','approved','returned','rejected','cancelled') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (equipment_id) REFERENCES equipment(id)
);

-- Password for all seeded accounts: password
INSERT INTO users (name,email,password,faculty,role) VALUES
('Admin','admin@utem.edu.my','$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','Staff','admin'),
('Ahmad','ahmad@utem.edu.my','$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','FTMK - Faculty of Information and Communications Technology','student'),
('Sarah','sarah@utem.edu.my','$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi','FAIX - Faculty of Artificial Intelligence and Cyber Security','student');

-- Sample facilities (edit names and locations to match the real UTeM venues)
INSERT INTO courts (name,type,category,capacity,location,status) VALUES
('Football Field (Bola Sepak)','Football','Team & Field Sports',22,'UTeM Stadium','active'),
('Futsal Court 1','Futsal','Team & Field Sports',10,'Main Hall Block B','active'),
('Futsal Court 2','Futsal','Team & Field Sports',10,'Main Hall Block B','active'),
('Hockey Field','Hockey','Team & Field Sports',22,'UTeM Stadium','active'),
('Rugby Field','Rugby','Team & Field Sports',30,'Field Block C','active'),
('Basketball Court 1','Basketball','Team & Field Sports',10,'Outdoor Court Block C','maintenance'),
('Basketball Court 2','Basketball','Team & Field Sports',10,'Outdoor Court Block C','active'),
('Netball Court','Netball','Team & Field Sports',14,'Outdoor Court Block C','active'),
('Volleyball Court','Volleyball','Team & Field Sports',12,'Main Hall Block B','active'),
('Handball Court','Handball','Team & Field Sports',14,'Main Hall Block B','active'),
('Sepak Takraw Court','Sepak Takraw','Team & Field Sports',6,'Sports Complex Block A','active'),
('Softball Field','Softball','Team & Field Sports',18,'Field Block C','active'),
('Badminton Court A','Badminton','Racquet, Target & Precision Sports',4,'Sports Complex Block A','active'),
('Badminton Court B','Badminton','Racquet, Target & Precision Sports',4,'Sports Complex Block A','active'),
('Badminton Court C','Badminton','Racquet, Target & Precision Sports',4,'Sports Complex Block A','active'),
('Tennis Court 1','Tennis','Racquet, Target & Precision Sports',4,'Outdoor Court Block C','active'),
('Table Tennis Room','Table Tennis','Racquet, Target & Precision Sports',8,'Sports Complex Block A','active'),
('Archery Range','Archery','Racquet, Target & Precision Sports',10,'Field Block C','active'),
('Lawn Bowls Green','Lawn Bowls','Racquet, Target & Precision Sports',8,'Field Block C','active'),
('Tenpin Bowling Alley','Tenpin Bowling','Racquet, Target & Precision Sports',6,'Sports Complex Block A','active'),
('Petanque Court','Petanque','Racquet, Target & Precision Sports',6,'Field Block C','active'),
('Martial Arts Hall (Silat, Karate, Taekwondo)','Martial Arts','Martial Arts & Water Sports',30,'Sports Complex Block A','active'),
('Kayaking Jetty','Kayaking','Martial Arts & Water Sports',10,'UTeM Lake','active');

INSERT INTO bookings (user_id,court_id,book_date,start_time,end_time,status,rating) VALUES
(2,2,CURDATE()-INTERVAL 6 DAY,'14:00','16:00','confirmed',5),
(2,13,CURDATE()-INTERVAL 4 DAY,'10:00','12:00','confirmed',4),
(3,13,CURDATE()-INTERVAL 3 DAY,'09:00','11:00','confirmed',4),
(3,7,CURDATE()-INTERVAL 2 DAY,'16:00','18:00','confirmed',3),
(2,3,CURDATE()+INTERVAL 2 DAY,'16:00','18:00','pending',NULL),
(3,14,CURDATE()+INTERVAL 3 DAY,'09:00','11:00','pending',NULL);

INSERT INTO announcements (title,body,category,event_date) VALUES
('Sukan Antara Fakulti (SAF) 2027','Registration is open for futsal, badminton, basketball and relay. Register your faculty team at the sports centre counter.','Tournament',CURDATE()+INTERVAL 30 DAY),
('Basketball Court 1 maintenance','Floor resurfacing in progress. Use Court 2 until further notice.','Maintenance',NULL),
('Inter-Hostel Badminton Cup','Doubles format. Limited to 16 pairs, first come first served.','Tournament',CURDATE()+INTERVAL 14 DAY);

INSERT INTO equipment (name,sport,category,total_qty) VALUES
('Football / Futsal Ball','Football','Team & Field Sports',20),
('Hockey Stick Set','Hockey','Team & Field Sports',15),
('Rugby Ball','Rugby','Team & Field Sports',12),
('Basketball','Basketball','Team & Field Sports',15),
('Netball','Netball','Team & Field Sports',12),
('Volleyball','Volleyball','Team & Field Sports',15),
('Handball','Handball','Team & Field Sports',10),
('Sepak Takraw Ball','Sepak Takraw','Team & Field Sports',12),
('Softball Bat and Glove Set','Softball','Team & Field Sports',8),
('Kabaddi Mat Set','Kabaddi','Team & Field Sports',4),
('Lawn Bowls Set','Lawn Bowls','Racquet, Target & Precision Sports',6),
('Tenpin Bowling Ball','Tenpin Bowling','Racquet, Target & Precision Sports',6),
('Darts Set','Darts','Racquet, Target & Precision Sports',8),
('Chess Set (Catur)','Chess','Racquet, Target & Precision Sports',10),
('Protective Gear Set (Silat, Karate, Taekwondo)','Martial Arts','Martial Arts & Fitness',10),
('Indoor Rowing Machine','Indoor Rowing','Martial Arts & Fitness',4),
('Bicycle (Berbasikal)','Cycling','Martial Arts & Fitness',8);

INSERT INTO loans (user_id,equipment_id,qty,borrow_date,return_date,status) VALUES
(2,4,2,CURDATE(),CURDATE()+INTERVAL 1 DAY,'pending'),
(3,17,1,CURDATE()-INTERVAL 1 DAY,CURDATE()+INTERVAL 1 DAY,'approved');
