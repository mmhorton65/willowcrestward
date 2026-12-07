export type NeighborTrivia = {
  id: string
  displayName: string
  organization: string
  prompt: string
  answerOptions: string[]
  correctAnswer: string
  fact: string
  status: 'approved' | 'pending'
}

export type NeighborSubmission = {
  displayName: string
  organization: string
  prompt: string
  answerOptions: string[]
  correctAnswer: string
  fact: string
  consent: boolean
}

export const sampleNeighbors: NeighborTrivia[] = [
  {
    id: 'sample-maria',
    displayName: 'Maria',
    organization: 'Primary',
    prompt: 'What makes Maria especially happy?',
    answerOptions: ['A good neighborhood walk', 'Fixing a bicycle', 'Learning a new recipe'],
    correctAnswer: 'A good neighborhood walk',
    fact: 'Maria loves long walks outside and always notices seasonal flowers.',
    status: 'approved',
  },
  {
    id: 'sample-daniel',
    displayName: 'Daniel',
    organization: 'Elders Quorum',
    prompt: 'What is Daniel learning to do?',
    answerOptions: ['Paint portraits', 'Make sourdough bread', 'Restore old radios'],
    correctAnswer: 'Make sourdough bread',
    fact: 'Daniel is on a friendly mission to perfect a sourdough loaf.',
    status: 'approved',
  },
  {
    id: 'sample-leah',
    displayName: 'Leah',
    organization: 'Young Women',
    prompt: 'What does Leah enjoy collecting?',
    answerOptions: ['Postcards from friends', 'Small maps', 'Board game pieces'],
    correctAnswer: 'Postcards from friends',
    fact: 'Leah keeps postcards from friends and loves hearing where they were sent.',
    status: 'approved',
  },
]
