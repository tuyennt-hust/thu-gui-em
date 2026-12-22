export interface LetterPage {
  heading: string
  paragraphs: string[]
  signature?: string
}

export const pages: LetterPage[] = [
  {heading:'Gửi em,', paragraphs:[
    'Ngoài cửa sổ, những dây đèn vừa sáng. Trên bàn là một nhành thông nhỏ và mấy tờ giấy màu kem.',
    'Giữa những ngày cuối năm, mong em có một khoảng lặng để thong thả đọc từng trang.'
  ]},
  {heading:'Một mùa Giáng sinh', paragraphs:[
    'Tháng Mười Hai về cùng những buổi chiều ngắn hơn. Trời vừa chạng vạng, ánh đèn đã trải dài trên phố.',
    'Đâu đó sau một ô cửa, ngôi sao giấy khẽ xoay trong gió.'
  ]},
  {heading:'Những điều nhỏ bé', paragraphs:[
    'Một tách trà còn ấm, một chiếc khăn mềm, vài quả quýt thơm đặt cạnh cửa sổ.',
    'Đôi khi, một buổi tối mùa đông chỉ cần chừng ấy thôi.'
  ]},
  {heading:'Những điều muốn nói', paragraphs:[
    'Cuối năm thường có nhiều việc phải làm. Cũng có những việc có thể để dành đến sáng mai.',
    'Tối nay, mong em có thời gian cho một điều mình thích.'
  ]},
  {heading:'Một lời chúc', paragraphs:[
    'Chúc em những sớm mai thức dậy thật nhẹ nhõm, những ngày đủ nắng và những đêm tròn giấc.',
    'Mong năm mới có thêm nhiều dịp để em mỉm cười.'
  ]},
  {heading:'Giáng sinh an lành', paragraphs:[
    'Khi gấp những trang giấy này lại, mong chút ấm áp của đêm Giáng sinh vẫn còn ở bên em.'
  ],signature:'Tháng Mười Hai, 2026'}
]
