import mysql from "mysql2/promise";
import express from "express";
import cors from "cors";
import multer from "multer";
import stream from "stream";
import csv from "csv-parser";

const app = express();
const PORT = 3000;
app.use(cors());
app.use(express.json());

const storage = multer.memoryStorage();
const upload = multer({ storage });

async function startServer() {
  const connection = await mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "123456",
    port: "3307",
    database: "community_library",
  });

  console.log("Conectado a la base de datos");

  // Obtener todos los préstamos con datos completos
  app.get("/data", async (req, res) => {
    const query = `
      SELECT 
        loans.id_loan AS id_prestamo, 
        users.name AS nombre_del_usuario, 
        users.user_identity AS identificacion_del_usuario, 
        users.email AS correo, 
        users.phone AS telefono, 
        books.title AS titulo, 
        books.isbn AS isbn, 
        books.release_year AS anio_de_publicacion, 
        books.author AS autor, 
        loans.loan_date AS fecha_prestamo, 
        loans.return_date AS fecha_devolucion, 
        loans.state AS estado 
      FROM loans
      INNER JOIN users ON loans.user_identity = users.user_identity
      INNER JOIN books ON books.isbn = loans.isbn;
    `;
    try {
      const [rows] = await connection.query(query);
      res.status(200).json(rows);
    } catch (err) {
      console.error("Error al obtener los datos:", err);
      res.status(500).json({ message: "Error al obtener los datos de la base de datos." });
    }
  });

  // Obtener estados (enum) para dropdown
  app.get("/status", async (req, res) => {
    const query = "SHOW COLUMNS FROM loans LIKE 'state'";
    try {
      const [rows] = await connection.query(query);
      const enumString = rows[0].Type;
      const statuses = enumString
        .substring(enumString.indexOf("(") + 1, enumString.indexOf(")"))
        .replace(/'/g, "")
        .split(",");
      const formattedStatuses = statuses.map((status) => ({ status_name: status.trim() }));
      res.status(200).json(formattedStatuses);
    } catch (err) {
      console.error("Error al obtener los estados:", err);
      res.status(500).json({ message: "Error al obtener los estados de préstamo." });
    }
  });

  // Eliminar préstamo por ID
  app.delete("/data/:id", async (req, res) => {
    const { id } = req.params;
    const query = "DELETE FROM loans WHERE id_loan = ?";
    try {
      const [result] = await connection.query(query, [id]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Préstamo no encontrado." });
      }
      res.status(200).json({ message: "Préstamo eliminado correctamente." });
    } catch (err) {
      console.error("Error al eliminar el préstamo:", err);
      res.status(500).json({ message: "Error al eliminar el préstamo." });
    }
  });

  // Actualizar préstamo (y datos relacionados)
  app.put("/data/:id", async (req, res) => {
    const { id } = req.params;
    const {
      nombre_del_usuario,
      identificacion_del_usuario,
      correo,
      telefono,
      titulo,
      isbn,
      anio_de_publicacion,
      autor,
      fecha_prestamo,
      fecha_devolucion,
      estado,
    } = req.body;

    // Validar que el préstamo existe
    try {
      const [existing] = await connection.query("SELECT * FROM loans WHERE id_loan = ?", [id]);
      if (existing.length === 0) {
        return res.status(404).json({ message: "Préstamo no encontrado." });
      }
    } catch (err) {
      console.error("Error verificando préstamo existente:", err);
      return res.status(500).json({ message: "Error interno del servidor." });
    }

    // Validar año de publicación (asignar valor por defecto 1900 si no válido)
    let releaseYear = 1900;
    if (anio_de_publicacion !== null && anio_de_publicacion !== undefined && anio_de_publicacion !== "") {
      const parsedYear = parseInt(anio_de_publicacion, 10);
      if (!isNaN(parsedYear) && parsedYear > 0) {
        releaseYear = parsedYear;
      }
    }

    // Normalizar fechas para MySQL (solo fecha YYYY-MM-DD)
    const fechaPrestamoSQL = fecha_prestamo ? fecha_prestamo.split("T")[0] : null;
    const fechaDevolucionSQL = fecha_devolucion ? fecha_devolucion.split("T")[0] : null;

    const updateLoanQuery = `
      UPDATE loans
      SET user_identity = ?, isbn = ?, loan_date = ?, return_date = ?, state = ?
      WHERE id_loan = ?;
    `;

    const updateUserQuery = `
      UPDATE users
      SET name = ?, phone = ?, email = ?
      WHERE user_identity = ?;
    `;

    const updateBookQuery = `
      UPDATE books
      SET author = ?, title = ?, release_year = ?
      WHERE isbn = ?;
    `;

    try {
      await connection.beginTransaction();

      // Actualizar usuario
      const [userResult] = await connection.query(updateUserQuery, [
        nombre_del_usuario,
        telefono,
        correo,
        identificacion_del_usuario,
      ]);

      // Insertar usuario si no existe
      if (userResult.affectedRows === 0) {
        await connection.query(
          "INSERT INTO users (name, user_identity, phone, email) VALUES (?, ?, ?, ?)",
          [nombre_del_usuario, identificacion_del_usuario, telefono, correo]
        );
      }

      // Actualizar libro
      const [bookResult] = await connection.query(updateBookQuery, [
        autor,
        titulo,
        releaseYear,
        isbn,
      ]);

      // Insertar libro si no existe
      if (bookResult.affectedRows === 0) {
        await connection.query(
          "INSERT INTO books (author, title, isbn, release_year) VALUES (?, ?, ?, ?)",
          [autor, titulo, isbn, releaseYear]
        );
      }

      // Actualizar préstamo
      await connection.query(updateLoanQuery, [
        identificacion_del_usuario,
        isbn,
        fechaPrestamoSQL,
        fechaDevolucionSQL,
        estado,
        id,
      ]);

      await connection.commit();

      // Consultar y devolver préstamo actualizado
      const [updatedRows] = await connection.query(`
        SELECT 
          loans.id_loan AS id_prestamo, 
          users.name AS nombre_del_usuario, 
          users.user_identity AS identificacion_del_usuario, 
          users.email AS correo, 
          users.phone AS telefono, 
          books.title AS titulo, 
          books.isbn AS isbn, 
          books.release_year AS anio_de_publicacion, 
          books.author AS autor, 
          loans.loan_date AS fecha_prestamo, 
          loans.return_date AS fecha_devolucion, 
          loans.state AS estado 
        FROM loans
        INNER JOIN users ON loans.user_identity = users.user_identity
        INNER JOIN books ON books.isbn = loans.isbn
        WHERE loans.id_loan = ?;
      `, [id]);

      res.status(200).json(updatedRows[0]);
    } catch (err) {
      await connection.rollback();
      console.error("Error al actualizar el préstamo:", err);
      res.status(500).json({ message: "Error al actualizar el préstamo." });
    }
  });

  // Subir y procesar archivo CSV
  app.post("/upload", upload.single("fileCSV"), async (req, res) => {
    if (!req.file) {
      return res.status(400).send("No se ha subido ningún archivo.");
    }

    const results = [];
    const bufferStream = stream.Readable.from(req.file.buffer);

    bufferStream
      .pipe(csv())
      .on("data", (data) => results.push(data))
      .on("end", async () => {
        try {
          await connection.beginTransaction();

          for (const row of results) {
            // Parsear año de publicación seguro (convertir a número o 1900 si no válido)
            let yearParsed = 1900;
            if (row["año de publicacion"]) {
              const py = parseInt(row["año de publicacion"], 10);
              if (!isNaN(py) && py > 0) {
                yearParsed = py;
              }
            }

            // Insertar usuario (o actualizar si existe)
            const userQuery = `
              INSERT INTO users(name, user_identity, phone, email)
              VALUES (?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE name=VALUES(name), phone=VALUES(phone), email=VALUES(email);
            `;
            await connection.query(userQuery, [
              row["nombre del usuario"],
              row["identificacion del usuario"],
              row["telefono"],
              row["correo"],
            ]);

            // Insertar libro (o actualizar si existe)
            const bookQuery = `
              INSERT INTO books(author, title, isbn, release_year)
              VALUES (?, ?, ?, ?)
              ON DUPLICATE KEY UPDATE author=VALUES(author), title=VALUES(title), release_year=VALUES(release_year);
            `;
            await connection.query(bookQuery, [
              row["autor"],
              row["titulo"],
              row["isbn"],
              yearParsed,
            ]);

            // Normalizar fechas para MySQL (solo fecha YYYY-MM-DD)
            const loanDate = row["fecha_prestamo"] ? row["fecha_prestamo"].split("T")[0] : null;
            const returnDate = row["fecha_devolucion"] ? row["fecha_devolucion"].split("T")[0] : null;

            // Insertar préstamo
            const loanQuery = `
              INSERT INTO loans(user_identity, isbn, loan_date, return_date, state)
              VALUES (?, ?, ?, ?, ?);
            `;
            await connection.query(loanQuery, [
              row["identificacion del usuario"],
              row["isbn"],
              loanDate,
              returnDate,
              row["estado"] ? row["estado"].toLowerCase() : null,
            ]);
          }

          await connection.commit();
          res.status(200).send("Archivo procesado y datos insertados correctamente.");
        } catch (err) {
          await connection.rollback();
          console.error("Error al procesar el archivo o insertar datos:", err);
          res.status(500).send("Error al procesar el archivo. Los cambios han sido revertidos.");
        }
      })
      .on("error", (err) => {
        console.error("Error en la lectura del CSV:", err);
        res.status(500).send("Hubo un error al leer el archivo CSV.");
      });
  });

  app.listen(PORT, () => {
    console.log(`Servidor escuchando en el puerto ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Error al iniciar el servidor:", err);
});
