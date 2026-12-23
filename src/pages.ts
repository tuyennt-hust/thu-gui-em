export interface LetterPage {
  salutation?: string
  closing?: string
  paragraphs: string[]
  signature?: string
}

export const pages: LetterPage[] = [
  {salutation:'Gửi em,',paragraphs:[
    'Giữa những ngày cuối năm, khi những ánh đèn Giáng sinh bắt đầu thắp sáng từng góc phố, anh muốn dành một chút thời gian để viết cho em những dòng này.'
  ]},
  {paragraphs:[
    'Ngoài cửa sổ, những dây đèn vừa sáng. Trên bàn là một nhành thông nhỏ và mấy tờ giấy màu kem.',
    'Một ngôi sao giấy khẽ xoay trong gió.'
  ]},
  {paragraphs:[
    'Một tách trà còn ấm, một chiếc khăn mềm, vài quả quýt thơm đặt cạnh cửa sổ.',
    'Có những buổi tối mùa đông chỉ cần chừng ấy thôi.'
  ]},
  {paragraphs:[
    'Cuối năm thường có nhiều việc phải làm. Cũng có những việc có thể để dành đến sáng mai.',
    'Tối nay, mong em có thời gian cho một điều mình thích.'
  ]},
  {paragraphs:[
    'Chúc em những sớm mai thức dậy thật nhẹ nhõm, những ngày đủ nắng và những đêm tròn giấc.',
    'Mong năm mới có thêm nhiều dịp để em mỉm cười.'
  ]},
  {paragraphs:['Mong rằng mùa đông năm nay sẽ dịu dàng với em hơn một chút.'],
    closing:'Giáng sinh an lành.',signature:''}
]
