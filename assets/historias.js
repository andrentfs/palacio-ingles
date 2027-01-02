/* Cada cena tem duas escolhas. O segundo passo depende da primeira decisão. */
window.Palacio.historias = [
  {
    titulo: 'A key in the hall',
    pergunta: ['Where did Emma find the key?', 'By the lift', 'In the kitchen', 0],
    cenas: {
      '': ['Emma waves from the third floor. “I found a key by the lift. It has a blue tag.”', 'Emma acena do terceiro andar. “Achei uma chave perto do elevador. Tem uma etiqueta azul.”', 'Ask the neighbours', 'Read the tag'],
      '0': ['Ryan opens his door. “My new roommate lost a key. Can you wait here?”', 'Ryan abre a porta. “Meu novo colega de apartamento perdeu uma chave. Pode esperar aqui?”', 'Wait for him', 'Leave a note'],
      '1': ['The tag says “Garden”. Emma points downstairs. “The gate is locked.”', 'Na etiqueta está escrito “Jardim”. Emma aponta para baixo. “O portão está trancado.”', 'Try the gate', 'Find the caretaker'],
      '00': ['The roommate shows you a matching blue tag. He can finally get in!', 'O colega mostra uma etiqueta azul igual. Finalmente ele consegue entrar!'],
      '01': ['Your note brings three neighbours to the lobby. Together you start a lost-and-found box.', 'Seu bilhete reúne três vizinhos no saguão. Juntos vocês criam uma caixa de achados e perdidos.'],
      '10': ['The gate opens onto a garden full of sunflowers. Emma invites you in.', 'O portão se abre para um jardim cheio de girassóis. Emma convida você para entrar.'],
      '11': ['The caretaker thanks you. His spare key has been missing for weeks.', 'O zelador agradece. A chave reserva dele estava sumida havia semanas.']
    }
  },
  {
    titulo: 'Two cups, one name',
    pergunta: ['What is on both cups?', 'A price', 'The same name', 1],
    cenas: {
      '': ['Jake puts two cups on the counter. Both say “Emma”, but only one has oat milk.', 'Jake põe dois copos no balcão. Os dois dizem “Emma”, mas só um tem leite de aveia.', 'Ask Jake', 'Call Emma'],
      '0': ['“The oat latte has a green sticker,” says Jake. Neither cup has one.', '“O café com leite de aveia tem um adesivo verde”, diz Jake. Nenhum copo tem adesivo.', 'Order a fresh one', 'Check the tray'],
      '1': ['Emma laughs. “I ordered tea! I am still on the bus.”', 'Emma ri. “Pedi chá! Ainda estou no ônibus.”', 'Wait outside', 'Look for the tea'],
      '00': ['Jake makes a new latte and labels it in front of you.', 'Jake faz outro café e coloca a etiqueta na sua frente.'],
      '01': ['A third cup sits on the tray. Its green sticker says “Emma B”.', 'Há um terceiro copo na bandeja. O adesivo verde diz “Emma B”.'],
      '10': ['Emma arrives just as the rain starts. You share an umbrella.', 'Emma chega quando começa a chover. Vocês dividem um guarda-chuva.'],
      '11': ['You spot a teapot by the window. Jake has saved a table for you both.', 'Você vê um bule junto à janela. Jake reservou uma mesa para vocês.']
    }
  },
  {
    titulo: 'Dinner upstairs',
    pergunta: ['What has stopped working?', 'The oven', 'The fridge', 0],
    cenas: {
      '': ['Ryan wants to cook for the neighbours tonight, but the oven has stopped working.', 'Ryan quer cozinhar para os vizinhos hoje à noite, mas o forno parou de funcionar.', 'Ask Emma for help', 'Plan a cold meal'],
      '0': ['Emma has a tiny oven and a big frying pan. “What shall we make?”', 'Emma tem um forno pequeno e uma frigideira grande. “O que vamos preparar?”', 'Bake small pizzas', 'Make pancakes'],
      '1': ['Jake brings bread and tomatoes. Ryan finds fresh herbs on the balcony.', 'Jake traz pão e tomates. Ryan encontra ervas frescas na varanda.', 'Make sandwiches', 'Mix a bread salad'],
      '00': ['Each neighbour adds a topping. The last pizza has five kinds of cheese.', 'Cada vizinho acrescenta um ingrediente. A última pizza tem cinco queijos.'],
      '01': ['Emma flips a pancake so high that everyone stops talking and cheers.', 'Emma joga uma panqueca tão alto que todos param de conversar e aplaudem.'],
      '10': ['You take a basket of sandwiches to the garden for a picnic.', 'Vocês levam uma cesta de sanduíches ao jardim para um piquenique.'],
      '11': ['Ryan writes down the recipe. The salad is now a building tradition.', 'Ryan anota a receita. A salada vira tradição no prédio.']
    }
  }
];
