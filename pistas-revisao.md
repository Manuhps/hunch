# Revisão das pistas (150 perguntas)

As três pistas de cada pergunta estão escritas no estilo **relativo**: estreitam a resposta sem dizer um facto novo.

- **Pista 1 (60 s)**, vaga: continente, século, tipo de coisa, número de algarismos.
- **Pista 2 (90 s)**, mais apertada: país vizinho, década, intervalo.
- **Pista 3 (120 s)**, quase lá: primeira letra e tamanho, ou um intervalo curto e o último algarismo.

## Como foram verificadas

- O servidor (`server/src/game/hints.js`) calcula a primeira letra, o número de letras (contando acentos, sem contar hífens nem algarismos) e de palavras a partir da resposta guardada, e rejeita a pista se estiver errada. Também verifica intervalos, séculos, décadas, número de algarismos, paridade e último algarismo nas respostas numéricas e nos anos.
- Nenhuma pista pode conter a resposta, uma palavra dela, nem o número (por exemplo `1910` fica de fora de uma pista que diga "década de 1910").
- A pista 1 e a pista 2 não podem dar letras nem palavras; nas respostas numéricas cada pista é mais apertada do que a anterior.
- Uma segunda implementação independente (Python) voltou a conferir as 126 respostas de texto (primeira letra, letras, palavras) e as 24 numéricas e de anos (intervalos, algarismos, paridade, último algarismo). Sem diferenças.
- **Factos** (continente, país vizinho, década de nascimento, nacionalidade) não são verificáveis por código: foram escritos à mão e revistos um a um. Vale a pena Manuel passar os olhos.

## Casos difíceis

- **Anos:** a pista 3 usa "depois de X e antes de Y" para não escrever o próprio ano como limite. Para 1910 a década chamar-se "1910" revelaria a resposta, por isso a pista 2 é "entre 1905 e 1915".
- **Respostas com variantes** (Mercúrio planeta ou elemento, Azoto ou nitrogénio, Tungsténio ou volfrâmio, Up, Ratatui, Agave, Torre, Estribo): as letras são da forma principal, e a pista 3 diz "Numa das formas aceites", "O título curto", "O título em português" ou "A palavra principal" quando é preciso.
- **Respostas com artigo** (A pele, O Sol, O negativo): a pista 3 diz "Com o artigo" e conta o artigo como palavra.
- **Hífens** (Baleia-azul, Tim Berners-Lee, Saint-Exupéry): as letras contam-se sem o hífen e a pista diz isso.
- **Respostas com algarismos** (Apollo 11, Exterminador Implacável 2): a pista 3 conta só as letras e avisa que vem um número a seguir.
- **Nomes artísticos e incertezas** (Bono, Freddie Mercury/Farrokh Bulsara, Lady Gaga/Stefani Germanotta, Camões): a pista diz "nome de registo" ou "terá nascido" e a década escolhida é válida para as duas datas possíveis de Camões (1524 ou 1525).
- **Saint-Exupéry** nasceu em 1900: a pista 1 não fala de século.
- **Natalie Portman** nasceu em Jerusalém: a pista fala de Médio Oriente em vez de nacionalidade.
- **Respostas numéricas com unidade** (Cerca de 300 000 km/s, Cerca de 8 minutos, -40 graus): os intervalos levam a unidade.

## Lista completa

| # | Resposta | Pista 1 (60 s) | Pista 2 (90 s) | Pista 3 (120 s) |
|---|---|---|---|---|
| 1 | Camberra | Fica no hemisfério sul, na Oceânia. | Fica no interior, no sudeste do país. | Começa por «C» e tem 8 letras. |
| 2 | Ottawa | Fica na América do Norte. | Fica no sudeste do país, na região mais povoada. | Começa por «O» e tem 6 letras. |
| 3 | África | Fica a sul da Europa, do outro lado do Mediterrâneo. | É o segundo continente com mais área. | Começa por «A» e tem 6 letras. |
| 4 | Mondego | O rio corre na região Centro de Portugal. | Desagua no Atlântico, a sul do Douro e a norte do Tejo. | Começa por «M» e tem 7 letras. |
| 5 | Vaticano | É um país da Europa. | Está totalmente rodeado por um só país, a Itália. | Começa por «V» e tem 8 letras. |
| 6 | A pele | Fica na parte de fora do corpo. | Cobre o corpo inteiro, da cabeça aos pés. | Escrita com o artigo, tem 2 palavras (1 letra e 4 letras) e começa por «A». |
| 7 | Mercúrio | É um dos quatro planetas rochosos do Sistema Solar. | Fica a menos de metade da distância da Terra ao Sol. | Começa por «M» e tem 8 letras. |
| 8 | Au | É um metal. | É um metal precioso de cor amarela. | Começa por «A» e tem 2 letras. |
| 9 | 206 | Tem 3 algarismos. | Está entre 200 e 250. | Está entre 205 e 210 e termina em 6. |
| 10 | Chita | É um mamífero carnívoro. | É um felino que vive sobretudo em África. | Começa por «C» e tem 5 letras. |
| 11 | Peru | Fica na América do Sul. | Tem costa no Pacífico e faz fronteira com o Brasil. | Começa por «P» e tem 4 letras. |
| 12 | Leonardo da Vinci | É um homem nascido no século XV. | É italiano, nascido na década de 1450. | Tem 3 palavras (8, 2 e 5 letras) e começa por «L». |
| 13 | 2016 | É um ano do século XXI. | É um ano da década de 2010. | Está depois de 2013 e antes de 2019 e termina em 6. |
| 14 | Oceano Pacífico | Tem costa nas Américas, na Ásia e na Oceânia. | Banha o Havai e a costa leste do Japão. | Tem 2 palavras (6 e 8 letras) e começa por «O». |
| 15 | 1440 | Tem 4 algarismos. | Está entre 1400 e 1500. | Está entre 1430 e 1450 e termina em 0. |
| 16 | Scar | É uma palavra da língua inglesa. | É uma palavra de uma só sílaba. | Começa por «S» e tem 4 letras. |
| 17 | Leonardo DiCaprio | É um homem nascido no século XX. | É norte-americano, nascido na década de 1970. | Tem 2 palavras (8 e 8 letras) e começa por «L». |
| 18 | Mjölnir | É o nome de uma arma, não de uma pessoa. | É um nome da mitologia nórdica. | Começa por «M» e tem 7 letras. |
| 19 | Vermelho | É uma cor. | É uma cor quente, como a do sangue. | Começa por «V» e tem 8 letras. |
| 20 | Up - Altamente! (Up) | É um filme estreado no século XXI. | Estreou-se na década de 2000. | O título curto começa por «U» e tem 2 letras. |
| 21 | Dióxido de carbono (CO₂) | É um composto químico, não um elemento. | É uma molécula formada por três átomos. | Por extenso, tem 3 palavras (7, 2 e 7 letras) e começa por «D». |
| 22 | Mercúrio | É um elemento químico metálico. | Partilha o nome com um planeta. | Começa por «M» e tem 8 letras. |
| 23 | 3 | Tem 1 algarismo. | É maior do que 1 e menor do que 6. | É ímpar e está entre 2 e 4. |
| 24 | Júpiter | Fica depois do cinturão de asteroides. | É o quinto planeta a contar do Sol. | Começa por «J» e tem 7 letras. |
| 25 | O negativo (O-) | É um dos oito tipos de sangue principais. | Pertence ao grupo O, que não tem antigénios A nem B nos glóbulos vermelhos. | Com o artigo, tem 2 palavras (1 letra e 8 letras) e começa por «O». |
| 26 | Queen | Formou-se no século XX. | Formou-se em Londres, na década de 1970. | Começa por «Q» e tem 5 letras. |
| 27 | The Weeknd | É um homem nascido no século XX. | É canadiano, nascido na década de 1990. | Tem 2 palavras (3 e 6 letras) e começa por «T». |
| 28 | 6 | Tem 1 algarismo. | Está entre 3 e 9. | É par e está entre 5 e 7. |
| 29 | Suécia | Fica na Europa. | É um país nórdico, vizinho da Noruega. | Começa por «S» e tem 6 letras. |
| 30 | José Afonso (Zeca Afonso) | É um homem nascido no século XX. | É português, nascido na década de 1920. | Numa das formas aceites, tem 2 palavras (4 e 6 letras) e começa por «J». |
| 31 | Ancara | Fica na Ásia. | Fica no interior do país, no planalto central. | Começa por «A» e tem 6 letras. |
| 32 | Vénus | É um planeta rochoso. | Fica entre Mercúrio e a Terra, a contar do Sol. | Começa por «V» e tem 5 letras. |
| 33 | Christopher Nolan | É um homem nascido no século XX. | É britânico, nascido na década de 1970. | Tem 2 palavras (11 e 5 letras) e começa por «C». |
| 34 | Tungsténio (ou volfrâmio) | É um metal. | Tem número atómico entre 70 e 80. | Numa das formas aceites, começa por «T» e tem 10 letras. |
| 35 | Chile e Equador | São dois países da América do Sul. | Ambos têm costa no Pacífico. | Tem 3 palavras (5 letras, 1 letra e 7 letras) e começa por «C». |
| 36 | Parasitas (Parasite) | O título em português está no plural. | É um filme da Coreia do Sul. | O título em português começa por «P» e tem 9 letras. |
| 37 | 1989 | É um ano do século XX. | É um ano da década de 1980. | Está depois de 1986 e antes de 1990 e termina em 9. |
| 38 | Estribo (no ouvido) | Fica na zona da cabeça. | Faz parte de uma cadeia de três ossos que transmitem o som. | Começa por «E» e tem 7 letras. |
| 39 | Pink Floyd | Formou-se no século XX. | Formou-se em Londres, na década de 1960. | Tem 2 palavras (4 e 5 letras) e começa por «P». |
| 40 | Nepal | Fica na Ásia. | Fica entre a China e a Índia. | Começa por «N» e tem 5 letras. |
| 41 | -40 graus | É um número negativo. | Está entre -50 e -30. | Está entre -41 e -39 e termina em 0. |
| 42 | Natalie Portman | É uma mulher nascida no século XX. | Nasceu no Médio Oriente, na década de 1980. | Tem 2 palavras (7 e 7 letras) e começa por «N». |
| 43 | Estreito de Gibraltar | É uma passagem de água entre dois continentes. | Liga o Atlântico ao Mediterrâneo. | Tem 3 palavras (8, 2 e 9 letras) e começa por «E». |
| 44 | 88 | Tem 2 algarismos. | Está entre 80 e 99. | Está entre 85 e 90 e termina em 8. |
| 45 | Andrómeda | O nome vem da mitologia grega. | É uma galáxia espiral. | Começa por «A» e tem 9 letras. |
| 46 | Hades | É uma divindade masculina da mitologia clássica. | É um dos irmãos mais velhos de Zeus. | Começa por «H» e tem 5 letras. |
| 47 | Azoto (nitrogénio) | É um elemento químico não metálico. | Tem número atómico entre 5 e 10. | Numa das formas aceites, começa por «A» e tem 5 letras. |
| 48 | Wellington | É uma cidade portuária. | Fica no extremo sul da Ilha do Norte. | Começa por «W» e tem 10 letras. |
| 49 | Uruguai | Fica na América do Sul. | Fica entre a Argentina e o Brasil. | Começa por «U» e tem 7 letras. |
| 50 | Açafrão | Vem de uma flor. | A flor é lilás e só se usa uma pequena parte dela. | Começa por «A» e tem 7 letras. |
| 51 | George Orwell | É um homem nascido no século XX. | É britânico, nascido na década de 1900. | Tem 2 palavras (6 e 6 letras) e começa por «G». |
| 52 | Hypertext Transfer Protocol | É uma expressão em inglês. | Tem a ver com a forma como se acede a páginas da Web. | Tem 3 palavras (9, 8 e 8 letras) e começa por «H». |
| 53 | Pablo Picasso | É um homem nascido no século XIX. | É espanhol, nascido na década de 1880. | Tem 2 palavras (5 e 7 letras) e começa por «P». |
| 54 | Torre (Serra da Estrela) | Fica no interior do país, na região Centro. | Fica a mais de 1900 metros de altitude. | A palavra principal começa por «T» e tem 5 letras. |
| 55 | Golfe | É um desporto jogado ao ar livre. | Usa tacos e uma bola pequena. | Começa por «G» e tem 5 letras. |
| 56 | Shigeru Miyamoto | É um homem nascido no século XX. | É japonês, nascido na década de 1950. | Tem 2 palavras (7 e 8 letras) e começa por «S». |
| 57 | Hotel Overlook | É um lugar fictício. | É um edifício isolado nas montanhas, nos Estados Unidos. | Tem 2 palavras (5 e 8 letras) e começa por «H». |
| 58 | Michael Jackson | É um homem nascido no século XX. | É norte-americano, nascido na década de 1950. | Tem 2 palavras (7 e 7 letras) e começa por «M». |
| 59 | Marie Curie | É uma mulher nascida no século XIX. | Nasceu na Polónia, na década de 1860. | Tem 2 palavras (5 e 5 letras) e começa por «M». |
| 60 | Apollo 11 | É uma missão espacial dos Estados Unidos. | Fez parte de um programa que decorreu entre 1961 e 1972. | Começa por «A» e tem 6 letras, seguidas de um número. |
| 61 | Rabat | Fica no norte de África. | Fica na costa do Atlântico. | Começa por «R» e tem 5 letras. |
| 62 | Saturno | É um planeta exterior. | É o sexto planeta a contar do Sol. | Começa por «S» e tem 7 letras. |
| 63 | Volga | É um rio da Europa. | Corre no maior país do mundo. | Começa por «V» e tem 5 letras. |
| 64 | Fiódor Dostoiévski | É um homem nascido no século XIX. | É russo, nascido na década de 1820. | Tem 2 palavras (6 e 11 letras) e começa por «F». |
| 65 | Yggdrasil | O nome é de origem nórdica. | É uma árvore sagrada, um freixo. | Começa por «Y» e tem 9 letras. |
| 66 | A Bela e o Monstro (Beauty and the Beast) | É um filme baseado num conto de fadas francês. | Estreou-se na década de 1990. | O título em português tem 5 palavras (1 letra, 4 letras, 1 letra, 1 letra e 7 letras) e começa por «A». |
| 67 | Farrokh Bulsara | É o nome de um homem nascido no século XX. | Nasceu em África, na década de 1940. | Tem 2 palavras (7 e 7 letras) e começa por «F». |
| 68 | Edvard Munch | É um homem nascido no século XIX. | É norueguês, nascido na década de 1860. | Tem 2 palavras (6 e 5 letras) e começa por «E». |
| 69 | Ohm | Tem o nome de uma pessoa. | Tem o nome de um físico alemão. | Começa por «O» e tem 3 letras. |
| 70 | Tim Berners-Lee | É um homem nascido no século XX. | É britânico, nascido na década de 1950. | Tem 2 palavras (3 e 10 letras, sem contar o hífen) e começa por «T». |
| 71 | 1143 | É um ano do século XII. | É um ano da década de 1140. | Está depois de 1140 e antes de 1146 e termina em 3. |
| 72 | 1914 | É um ano do século XX. | É um ano da década de 1910. | Está depois de 1911 e antes de 1917 e termina em 4. |
| 73 | Agave (agave azul) | É uma planta de regiões áridas. | É originária do México. | A palavra principal começa por «A» e tem 5 letras. |
| 74 | 1994 | É um ano do século XX. | É um ano da década de 1990. | Está depois de 1991 e antes de 1997 e termina em 4. |
| 75 | 15 | Tem 2 algarismos. | Está entre 10 e 20. | Está entre 13 e 17 e termina em 5. |
| 76 | Astana | Fica na Ásia Central. | Fica no norte do país. | Começa por «A» e tem 6 letras. |
| 77 | Fémur | Fica na metade inferior do corpo. | Fica entre a anca e o joelho. | Começa por «F» e tem 5 letras. |
| 78 | Quentin Tarantino | É um homem nascido no século XX. | É norte-americano, nascido na década de 1960. | Tem 2 palavras (7 e 9 letras) e começa por «Q». |
| 79 | Hidrogénio | É um gás à temperatura ambiente. | Tem número atómico entre 1 e 5. | Começa por «H» e tem 10 letras. |
| 80 | Barcelona | Fica no sul da Europa. | Fica no nordeste de Espanha, junto ao mar. | Começa por «B» e tem 9 letras. |
| 81 | Antonio Vivaldi | É um homem nascido no século XVII. | É italiano, nascido na década de 1670. | Tem 2 palavras (7 e 7 letras) e começa por «A». |
| 82 | Lago Baikal | É uma massa de água na Ásia. | Fica no sul da Sibéria. | Tem 2 palavras (4 e 6 letras) e começa por «L». |
| 83 | Marte | É um planeta rochoso. | Fica logo depois da Terra, a contar do Sol. | Começa por «M» e tem 5 letras. |
| 84 | Luís Vaz de Camões | É um homem que terá nascido no século XVI. | É português e terá nascido na década de 1520. | Tem 4 palavras (4, 3, 2 e 6 letras) e começa por «L». |
| 85 | 1498 | É um ano do século XV. | É um ano da década de 1490. | Está depois de 1495 e antes de 1500 e termina em 8. |
| 86 | Cerca de 300 000 km/s | Tem 6 algarismos. | Está entre 250 000 e 350 000 km/s. | Está entre 295 000 e 305 000 km/s. |
| 87 | Amy Winehouse | É uma mulher nascida no século XX. | É britânica, nascida na década de 1980. | Tem 2 palavras (3 e 9 letras) e começa por «A». |
| 88 | Iene | É uma moeda da Ásia. | É a moeda de um país formado por ilhas. | Começa por «I» e tem 4 letras. |
| 89 | Atenas | Fica na Europa. | Fica no sudeste da Europa, num país com muitas ilhas. | Começa por «A» e tem 6 letras. |
| 90 | Shrek | É um filme estreado no século XXI. | Estreou-se na década de 2000. | Começa por «S» e tem 5 letras. |
| 91 | Hanói | Fica na Ásia. | Fica no norte do país, no Sudeste Asiático. | Começa por «H» e tem 5 letras. |
| 92 | 46 | Tem 2 algarismos. | Está entre 40 e 50. | Está entre 45 e 47 e termina em 6. |
| 93 | Francis Ford Coppola | É um homem nascido no século XX. | É norte-americano, nascido na década de 1930. | Tem 3 palavras (7, 4 e 7 letras) e começa por «F». |
| 94 | Kilimanjaro | Fica em África. | Fica no leste de África. | Começa por «K» e tem 11 letras. |
| 95 | Isaac Newton | É um homem nascido no século XVII. | É inglês, nascido na década de 1640. | Tem 2 palavras (5 e 6 letras) e começa por «I». |
| 96 | Saara | Fica em África. | Ocupa grande parte do norte de África. | Começa por «S» e tem 5 letras. |
| 97 | Gabriel García Márquez | É um homem nascido no século XX. | É colombiano, nascido na década de 1920. | Tem 3 palavras (7, 6 e 7 letras) e começa por «G». |
| 98 | Stefani Germanotta | É o nome de uma mulher nascida no século XX. | É norte-americana, nascida na década de 1980. | Tem 2 palavras (7 e 10 letras) e começa por «S». |
| 99 | 1974 | É um ano do século XX. | É um ano da década de 1970. | Está depois de 1971 e antes de 1977 e termina em 4. |
| 100 | Watt | Tem o nome de uma pessoa. | Tem o nome de um engenheiro escocês. | Começa por «W» e tem 4 letras. |
| 101 | Reiquiavique | Fica na Europa. | Fica numa ilha do Atlântico Norte. | Começa por «R» e tem 12 letras. |
| 102 | Vitamina D | É um nutriente de que o corpo precisa em pequenas quantidades. | Dissolve-se em gorduras, não em água. | Tem 2 palavras (8 letras e 1 letra) e começa por «V». |
| 103 | Millennium Falcon | É uma nave de uma saga de ficção científica. | A segunda palavra é o nome de uma ave, em inglês. | Tem 2 palavras (10 e 6 letras) e começa por «M». |
| 104 | Brasil | Fica no hemisfério ocidental. | Fala-se a mesma língua que em Portugal. | Começa por «B» e tem 6 letras. |
| 105 | Luís Figo | É um homem nascido no século XX. | É português, nascido na década de 1970. | Tem 2 palavras (4 e 4 letras) e começa por «L». |
| 106 | Berna | Fica na Europa. | Fica num país sem acesso ao mar. | Começa por «B» e tem 5 letras. |
| 107 | Pâncreas | Fica dentro do tronco. | Fica na parte superior do abdómen. | Começa por «P» e tem 8 letras. |
| 108 | Steven Spielberg | É um homem nascido no século XX. | É norte-americano, nascido na década de 1940. | Tem 2 palavras (6 e 9 letras) e começa por «S». |
| 109 | Rússia | Fica no hemisfério norte. | Tem fronteira com a Noruega e com a China. | Começa por «R» e tem 6 letras. |
| 110 | Na | É um metal. | É um metal alcalino. | Começa por «N» e tem 2 letras. |
| 111 | Miguel de Cervantes | É um homem nascido no século XVI. | É espanhol, nascido na década de 1540. | Tem 3 palavras (6, 2 e 9 letras) e começa por «M». |
| 112 | Vincent van Gogh | É um homem nascido no século XIX. | É holandês, nascido na década de 1850. | Tem 3 palavras (7, 3 e 4 letras) e começa por «V». |
| 113 | 1945 | É um ano do século XX. | É um ano da década de 1940. | Está depois de 1942 e antes de 1948 e termina em 5. |
| 114 | Bono | É um nome artístico, não o nome de registo. | É de um cantor irlandês, nascido na década de 1960. | Começa por «B» e tem 4 letras. |
| 115 | Jordânia | Fica na Ásia. | Fica no Médio Oriente, a sul da Síria. | Começa por «J» e tem 8 letras. |
| 116 | 8 | Tem 1 algarismo. | Está entre 5 e 9. | É par e está entre 7 e 9. |
| 117 | Real Madrid | É um clube da Europa. | É de uma capital europeia. | Tem 2 palavras (4 e 6 letras) e começa por «R». |
| 118 | Mandarim | É uma língua da Ásia. | É a língua com mais falantes nativos do mundo. | Começa por «M» e tem 8 letras. |
| 119 | Exterminador Implacável 2 | É um filme estreado no século XX. | Estreou-se na década de 1990. | Começa por «E» e tem 22 letras, mais um algarismo. |
| 120 | Camada de ozono | Fica na atmosfera, longe do solo. | Fica sobretudo entre 15 e 35 km de altitude. | Tem 3 palavras (6, 2 e 5 letras) e começa por «C». |
| 121 | Oslo | Fica na Europa. | É uma capital nórdica. | Começa por «O» e tem 4 letras. |
| 122 | 32 | Tem 2 algarismos. | Está entre 30 e 40. | Está entre 31 e 33 e termina em 2. |
| 123 | James Cameron | É um homem nascido no século XX. | É canadiano, nascido na década de 1950. | Tem 2 palavras (5 e 7 letras) e começa por «J». |
| 124 | Roma | Fica na Europa. | Fica numa península com forma de bota. | Começa por «R» e tem 4 letras. |
| 125 | Fe | É um metal. | É um metal de transição, muito usado na construção. | Começa por «F» e tem 2 letras. |
| 126 | William Shakespeare | É um homem nascido no século XVI. | É inglês, nascido na década de 1560. | Tem 2 palavras (7 e 11 letras) e começa por «W». |
| 127 | Miguel Ângelo | É um homem nascido no século XV. | É italiano, nascido na década de 1470. | Tem 2 palavras (6 e 6 letras) e começa por «M». |
| 128 | 1492 | É um ano do século XV. | É um ano da década de 1490. | Está depois de 1489 e antes de 1495 e termina em 2. |
| 129 | Elvis Presley | É um homem nascido no século XX. | É norte-americano, nascido na década de 1930. | Tem 2 palavras (5 e 7 letras) e começa por «E». |
| 130 | Camboja | Fica na Ásia. | Fica no Sudeste Asiático, entre o Vietname e a Tailândia. | Começa por «C» e tem 7 letras. |
| 131 | O Sol | É um corpo celeste. | É o centro do Sistema Solar. | Com o artigo, tem 2 palavras (1 letra e 3 letras) e começa por «O». |
| 132 | Ciclismo | É um desporto de resistência. | Pratica-se sobre duas rodas. | Começa por «C» e tem 8 letras. |
| 133 | Baleia-azul | É um mamífero. | É um mamífero marinho. | Começa por «B» e tem 10 letras (sem contar o hífen). |
| 134 | Frozen | O título é uma palavra inglesa. | Em português significa «congelado». | Começa por «F» e tem 6 letras. |
| 135 | Eletrão | Existe em todos os átomos. | Tem uma massa muito menor do que a do protão. | Começa por «E» e tem 7 letras. |
| 136 | Budapeste | Fica na Europa. | Fica na Europa Central, num país sem costa. | Começa por «B» e tem 9 letras. |
| 137 | 4 | Tem 1 algarismo. | Está entre 2 e 6. | É par e está entre 3 e 5. |
| 138 | Alfred Hitchcock | É um homem nascido no século XIX. | É britânico, nascido na década de 1890. | Tem 2 palavras (6 e 9 letras) e começa por «A». |
| 139 | Evereste | Fica na Ásia. | Fica na fronteira entre dois países asiáticos. | Começa por «E» e tem 8 letras. |
| 140 | Ag | É um metal. | É um metal precioso, branco e brilhante. | Começa por «A» e tem 2 letras. |
| 141 | Antoine de Saint-Exupéry | Foi escritor e piloto. | É francês, nascido na década de 1900. | Tem 3 palavras (7, 2 e 12 letras, sem contar o hífen) e começa por «A». |
| 142 | Salvador Dalí | É um homem nascido no século XX. | É espanhol, nascido na década de 1900. | Tem 2 palavras (8 e 4 letras) e começa por «S». |
| 143 | 1910 | É um ano do século XX. | Está entre 1905 e 1915. | Está depois de 1909 e antes de 1913 e termina em 0. |
| 144 | The Beatles | É uma banda formada no século XX. | Formou-se em Liverpool, na década de 1960. | Tem 2 palavras (3 e 7 letras) e começa por «T». |
| 145 | Índia | Fica na Ásia. | Faz fronteira com o Paquistão e com a China. | Começa por «I» e tem 5 letras. |
| 146 | Cerca de 8 minutos | Dura menos de 60 minutos. | Está entre 5 e 10 minutos. | Está entre 7 e 9 minutos. |
| 147 | 5 | Tem 1 algarismo. | Está entre 3 e 7. | É ímpar e está entre 4 e 6. |
| 148 | Morcego | Tem sangue quente e pelo. | É ativo sobretudo à noite. | Começa por «M» e tem 7 letras. |
| 149 | Ratatui (Ratatouille) | O título original é uma palavra francesa. | É também o nome de um prato de legumes. | O título em português começa por «R» e tem 7 letras. |
| 150 | Alexander Graham Bell | É um homem nascido no século XIX. | É escocês, nascido na década de 1840. | Tem 3 palavras (9, 6 e 4 letras) e começa por «A». |
