const produtos = [];
const registros = [];
const CHAVE_DADOS = "casa-do-pao-dados";

function salvar() {
  localStorage.setItem(
    CHAVE_DADOS,
    JSON.stringify({
      produtos,
      registros: registros.map((movimento) => ({
        ...movimento,
        data: movimento.data.toISOString(),
      })),
    }),
  );
}

function carregar() {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE_DADOS));
    if (!dados || !Array.isArray(dados.produtos) || !Array.isArray(dados.registros)) {
      return;
    }

    for (const produto of dados.produtos) {
      if (
        Number.isInteger(produto.id) &&
        typeof produto.nome === "string" &&
        (produto.unidade === "un" || produto.unidade === "kg") &&
        Number.isSafeInteger(produto.preco) &&
        produto.preco > 0
      ) {
        produtos.push({
          ...produto,
          escala: produto.unidade === "kg" ? 1000 : 1,
        });
      }
    }

    for (const movimento of dados.registros) {
      if (
        produtos.some((produto) => produto.id === movimento.id) &&
        ["Produção", "Venda", "Perda"].includes(movimento.tipo) &&
        Number.isSafeInteger(movimento.quantidade) &&
        movimento.quantidade > 0
      ) {
        registros.push({
          ...movimento,
          data: new Date(movimento.data),
        });
      }
    }
  } catch {
    localStorage.removeItem(CHAVE_DADOS);
  }
}

function numero(valor, casasDecimais) {
  const partes = String(valor).trim().replace(",", ".").split(".");
  if (
    partes.length > 2 ||
    partes.some((parte) => !/^\d+$/.test(parte)) ||
    (partes[1] || "").length > casasDecimais
  ) {
    throw new Error(
      `Confira a unidade e use até ${casasDecimais} casas decimais.`,
    );
  }

  const resultado = Number(
    partes[0] + (partes[1] || "").padEnd(casasDecimais, "0"),
  );
  if (
    !Number.isSafeInteger(resultado) ||
    resultado <= 0 ||
    resultado > 90000000
  ) {
    throw new Error("Valor inválido ou fora do limite da simulação.");
  }
  return resultado;
}

function cadastrar(nome, unidade, preco) {
  nome = nome.trim();
  if (
    !nome ||
    produtos.some((produto) => produto.nome.toLowerCase() === nome.toLowerCase())
  ) {
    throw new Error("Informe um nome diferente e não vazio.");
  }

  const produto = {
    id: produtos.length + 1,
    nome,
    unidade,
    preco: numero(preco, 2),
    escala: unidade === "kg" ? 1000 : 1,
  };
  produtos.push(produto);
  return produto;
}

function resumo(produto) {
  const resultado = { Produção: 0, Venda: 0, Perda: 0 };
  for (const movimento of registros) {
    if (movimento.id === produto.id) {
      resultado[movimento.tipo] += movimento.quantidade;
    }
  }
  resultado.saldo = resultado.Produção - resultado.Venda - resultado.Perda;
  return resultado;
}

function registrar(produto, tipo, valor, motivo = "") {
  if (!produto) {
    throw new Error("Cadastre um produto.");
  }

  const quantidade = numero(valor, produto.escala === 1 ? 0 : 3);
  if (tipo === "Perda" && !motivo.trim()) {
    throw new Error("Descreva o motivo da perda.");
  }
  if (tipo !== "Produção" && quantidade > resumo(produto).saldo) {
    throw new Error(
      `Saldo insuficiente. Disponível: ${resumo(produto).saldo / produto.escala} ${produto.unidade}`,
    );
  }

  const valorVenda =
    tipo === "Venda"
      ? Math.round((quantidade * produto.preco) / produto.escala)
      : 0;
  registros.push({
    id: produto.id,
    tipo,
    quantidade,
    valor: valorVenda,
    motivo: tipo === "Perda" ? motivo.trim() : "",
    data: new Date(),
  });
  return valorVenda;
}

function receita() {
  return registros.reduce((total, movimento) => total + movimento.valor, 0);
}

const elemento = (id) => document.getElementById(id);
const real = (valor) =>
  (valor / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
const quantidadeFormatada = (valor, produto) =>
  `${(valor / produto.escala).toLocaleString("pt-BR")} ${produto.unidade}`;

function adicionarLinha(id, campos) {
  const linha = elemento(id).insertRow();
  for (const campo of campos) {
    linha.insertCell().textContent = campo;
  }
}

function popularProdutos() {
  elemento("prod").replaceChildren();
  for (const produto of produtos) {
    elemento("prod").add(
      new Option(
        `${produto.nome} (${produto.unidade})`,
        produto.id,
        false,
        produto.id === produtos[produtos.length - 1].id,
      ),
    );
  }
}

function mostrar() {
  elemento("estoque").replaceChildren();
  elemento("hist").replaceChildren();

  for (const produto of produtos) {
    const resultado = resumo(produto);
    adicionarLinha("estoque", [
      produto.nome,
      `${real(produto.preco)}/${produto.unidade}`,
      ...[
        resultado.Produção,
        resultado.Venda,
        resultado.Perda,
        resultado.saldo,
      ].map((valor) => quantidadeFormatada(valor, produto)),
    ]);
  }

  for (const movimento of [...registros].reverse()) {
    const produto = produtos[movimento.id - 1];
    adicionarLinha("hist", [
      movimento.data.toLocaleTimeString("pt-BR"),
      produto.nome,
      movimento.tipo,
      quantidadeFormatada(movimento.quantidade, produto),
      movimento.tipo === "Venda" ? real(movimento.valor) : "—",
      movimento.motivo || "—",
    ]);
  }

  elemento("total").textContent = `Total vendido: ${real(receita())}`;
  elemento("mov").querySelector("button[type='submit']").disabled =
    produtos.length === 0;
}

elemento("cad").addEventListener("submit", (evento) => {
  evento.preventDefault();
  elemento("msg").textContent = "";
  elemento("nome").removeAttribute("aria-invalid");
  elemento("preco").removeAttribute("aria-invalid");
  try {
    const produto = cadastrar(
      elemento("nome").value,
      elemento("un").value,
      elemento("preco").value,
    );
    elemento("prod").add(
      new Option(
        `${produto.nome} (${produto.unidade})`,
        produto.id,
        true,
        true,
      ),
    );
    elemento("msg").textContent = `${produto.nome} cadastrado.`;
    salvar();
    evento.target.reset();
    mostrar();
  } catch (erro) {
    elemento("msg").textContent = erro.message;
    elemento("nome").setAttribute("aria-invalid", "true");
  }
});

elemento("tipo").addEventListener("change", () => {
  elemento("mot").hidden = elemento("tipo").value !== "Perda";
  elemento("motivo").required = elemento("tipo").value === "Perda";
  elemento("info").textContent = "";
});

elemento("mov").addEventListener("submit", (evento) => {
  evento.preventDefault();
  elemento("info").textContent = "";
  elemento("qtd").removeAttribute("aria-invalid");
  elemento("motivo").removeAttribute("aria-invalid");
  try {
    const tipo = elemento("tipo").value;
    const valor = registrar(
      produtos[elemento("prod").value - 1],
      tipo,
      elemento("qtd").value,
      elemento("motivo").value,
    );
    elemento("info").textContent =
      tipo === "Venda"
        ? `Venda registrada: ${real(valor)}`
        : `${tipo} registrada.`;
    elemento("qtd").value = "";
    elemento("motivo").value = "";
    salvar();
    mostrar();
  } catch (erro) {
    elemento("info").textContent = erro.message;
    elemento("qtd").setAttribute("aria-invalid", "true");
  }
});

carregar();
popularProdutos();
mostrar();
