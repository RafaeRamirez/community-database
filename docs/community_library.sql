CREATE DATABASE community_library;
USE community_library;

CREATE TABLE users( 
  name VARCHAR(50) NOT NULL,
  user_identity INT NOT NULL UNIQUE PRIMARY KEY,
  phone VARCHAR(30),
  email VARCHAR(255) UNIQUE
);

CREATE TABLE books (
  author VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  isbn VARCHAR(255) NOT NULL UNIQUE PRIMARY KEY,
  release_year INT NULL
);

CREATE TABLE loans( 
  id_loan INT NOT NULL PRIMARY KEY AUTO_INCREMENT UNIQUE,
  user_identity INT NOT NULL,
  isbn VARCHAR(255) NOT NULL,
  loan_date DATE,
  return_date DATE,
  state ENUM("activo", "retrasado", "entregado"),
  FOREIGN KEY (user_identity) REFERENCES users(user_identity),
  FOREIGN KEY (isbn) REFERENCES books(isbn)
);
