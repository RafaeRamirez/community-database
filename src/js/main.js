// main.js (ejemplo)

const form = document.getElementById("fileForm");
const tableData = document.getElementById("tableData");

const editModal = document.getElementById("editModal");
const editForm = document.getElementById("editForm");
const cancelEditBtn = document.getElementById("cancelEdit");

let loansData = [];

// Función para renderizar datos en la tabla
function renderizarDatos() {
  tableData.innerHTML = loansData.map(row => `
    <tr>
      <td>${row.id_prestamo}</td>
      <td>${row.nombre_del_usuario}</td>
      <td>${row.identificacion_del_usuario}</td>
      <td>${row.correo}</td>
      <td>${row.telefono}</td>
      <td>${row.titulo}</td>
      <td>${row.isbn}</td>
      <td>${row.anio_de_publicacion || "N/A"}</td>
      <td>${row.autor}</td>
      <td>${new Date(row.fecha_prestamo).toLocaleDateString()}</td>
      <td>${new Date(row.fecha_devolucion).toLocaleDateString()}</td>
      <td>${row.estado}</td>
      <td>
        <button class="btn-edit" data-id="${row.id_prestamo}">Editar</button>
        <button class="btn-delete" data-id="${row.id_prestamo}">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

// Carga inicial de datos desde el backend
async function cargarDatos() {
  try {
    const res = await fetch("http://localhost:3000/data");
    if (!res.ok) throw new Error("Error cargando datos");
    loansData = await res.json();
    renderizarDatos();
  } catch (error) {
    alert(error.message);
  }
}

// Abre el modal con datos para editar
function openEditModal(id) {
  const loan = loansData.find(l => l.id_prestamo === id);
  if (!loan) return alert("Préstamo no encontrado");

  editForm.editId.value = loan.id_prestamo;
  editForm.editNombre.value = loan.nombre_del_usuario;
  editForm.editIdentificacion.value = loan.identificacion_del_usuario;
  editForm.editCorreo.value = loan.correo;
  editForm.editTelefono.value = loan.telefono;
  editForm.editTitulo.value = loan.titulo;
  editForm.editIsbn.value = loan.isbn;
  editForm.editAno.value = loan.anio_de_publicacion;
  editForm.editAutor.value = loan.autor;
  editForm.editFechaPrestamo.value = loan.fecha_prestamo?.slice(0,10);
  editForm.editFechaDevolucion.value = loan.fecha_devolucion?.slice(0,10);
  editForm.editEstado.value = loan.estado;

  editModal.style.display = "block";
}

// Cierra el modal
cancelEditBtn.addEventListener("click", () => {
  editModal.style.display = "none";
});

// Evento para enviar formulario edición
editForm.addEventListener("submit", async e => {
  e.preventDefault();

  const id = parseInt(editForm.editId.value);
  if (!id) return alert("ID inválido");

  const updatedLoan = {
    nombre_del_usuario: editForm.editNombre.value.trim(),
    identificacion_del_usuario: editForm.editIdentificacion.value.trim(),
    correo: editForm.editCorreo.value.trim(),
    telefono: editForm.editTelefono.value.trim(),
    titulo: editForm.editTitulo.value.trim(),
    isbn: editForm.editIsbn.value.trim(),
    anio_de_publicacion: Number(editForm.editAno.value),
    autor: editForm.editAutor.value.trim(),
    fecha_prestamo: editForm.editFechaPrestamo.value,
    fecha_devolucion: editForm.editFechaDevolucion.value,
    estado: editForm.editEstado.value.trim(),
  };

  try {
    const res = await fetch(`http://localhost:3000/data/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedLoan),
    });
    if (!res.ok) throw new Error("Error al actualizar");

    const index = loansData.findIndex(l => l.id_prestamo === id);
    if (index !== -1) loansData[index] = { id_prestamo: id, ...updatedLoan };

    renderizarDatos();
    editModal.style.display = "none";

  } catch (err) {
    alert(err.message);
  }
});

// Evento para subir archivo CSV
form.addEventListener("submit", async e => {
  e.preventDefault();
  const fileInput = form.querySelector('input[type="file"]');
  if (!fileInput.files.length) return alert("Seleccione un archivo");

  const formData = new FormData();
  formData.append("fileCSV", fileInput.files[0]);

  try {
    const res = await fetch("http://localhost:3000/upload", {
      method: "POST",
      body: formData,
    });
    if (!res.ok) throw new Error("Error subiendo archivo");

    alert("Archivo cargado correctamente");
    await cargarDatos();
  } catch (error) {
    alert(error.message);
  }
});

// Delegación para botones editar y eliminar
tableData.addEventListener("click", e => {
  if (e.target.matches(".btn-edit")) {
    const id = parseInt(e.target.dataset.id);
    openEditModal(id);
  } else if (e.target.matches(".btn-delete")) {
    const id = parseInt(e.target.dataset.id);
    if (confirm("¿Desea eliminar este préstamo?")) {
      fetch(`http://localhost:3000/data/${id}`, { method: "DELETE" })
        .then(res => {
          if (!res.ok) throw new Error("Error eliminando préstamo");
          loansData = loansData.filter(l => l.id_prestamo !== id);
          renderizarDatos();
        })
        .catch(err => alert(err.message));
    }
  }
});

// Carga datos al inicio
cargarDatos();
