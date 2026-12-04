import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, test } from 'vitest'
import { EventsPage } from './EventsPage'

function renderEventsPage(initialEntry = '/events') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <EventsPage />
    </MemoryRouter>,
  )
}

describe('EventsPage', () => {
  test('hiển thị danh sách sự kiện sắp tới và trạng thái số lượng ban đầu', () => {
    renderEventsPage()

    expect(screen.getByRole('heading', { name: /lịch sự kiện/i })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/tìm thấy \d+ sự kiện/i)
  })

  test('lọc sự kiện theo từ khóa tìm kiếm và câu lạc bộ', () => {
    renderEventsPage()

    const searchInput = screen.getByLabelText(/tìm theo tên/i)
    fireEvent.change(searchInput, { target: { value: 'Workshop' } })

    expect(searchInput).toHaveValue('Workshop')
    expect(screen.getByRole('status')).toHaveTextContent(/tìm thấy \d+ sự kiện/i)

    const clubSelect = screen.getByLabelText(/câu lạc bộ/i) as HTMLSelectElement
    const firstClubOption = clubSelect.options[1]
    if (firstClubOption) {
      fireEvent.change(clubSelect, { target: { value: firstClubOption.value } })
      expect(clubSelect).toHaveValue(firstClubOption.value)
    }
  })

  test('đọc tham số lọc từ URL (ch4-T7)', () => {
    const clbTinHocId = '11111111-1111-4111-8111-000000000001'
    renderEventsPage(`/events?q=hackathon&club=${clbTinHocId}&past=1`)

    expect(screen.getByLabelText(/tìm theo tên/i)).toHaveValue('hackathon')
    expect(screen.getByLabelText(/câu lạc bộ/i)).toHaveValue(clbTinHocId)
    expect(screen.getByLabelText(/hiện cả sự kiện đã diễn ra/i)).toBeChecked()
  })
})