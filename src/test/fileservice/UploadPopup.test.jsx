import { render, screen, fireEvent } from "@testing-library/react"
import { describe, test, expect, vi } from "vitest"
import UploadPopup from "../../components/fileservice/UploadPopup"

describe("UploadPopup", () => {
    const props = () => ({ onFilesSelected: vi.fn(), onDrop: vi.fn(), onClose: vi.fn(), isTransferring: false, uploadedFiles: 0 })

    test("opens a file picker and forwards file selection", () => {
        const callbacks = props()
        render(<UploadPopup {...callbacks} />)
        expect(screen.queryByText("Upload files or folders")).not.toBeInTheDocument()
        expect(screen.queryByText("Nested folders and empty folders are included.")).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Close" }).parentElement)
            .toBe(screen.getByRole("button", { name: "Choose files" }).parentElement)
        const input = screen.getByLabelText("Choose files to upload")
        const click = vi.spyOn(input, "click")
        fireEvent.click(screen.getByRole("button", { name: "Choose files" }))
        expect(click).toHaveBeenCalledOnce()
        fireEvent.change(input, { target: { files: [new File(["hello"], "hello.txt")] } })
        expect(callbacks.onFilesSelected).toHaveBeenCalledOnce()
    })

    test("accepts drops in the modal and clears the highlight", () => {
        const callbacks = props()
        render(<UploadPopup {...callbacks} />)
        const zone = screen.getByText("Drag files or folders here").parentElement
        fireEvent.dragOver(zone)
        expect(zone).toHaveClass("dragging")
        fireEvent.drop(zone, { dataTransfer: { items: [] } })
        expect(callbacks.onDrop).toHaveBeenCalledOnce()
        expect(zone).not.toHaveClass("dragging")
    })

    test("supports Escape and contains keyboard focus", () => {
        const callbacks = props()
        render(<UploadPopup {...callbacks} />)
        const dialog = screen.getByRole("dialog")
        expect(dialog).toHaveFocus()
        fireEvent.keyDown(dialog, { key: "Tab" })
        expect(screen.getByRole("button", { name: "Choose files" })).toHaveFocus()
        fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true })
        expect(screen.getByRole("button", { name: "Close" })).toHaveFocus()
        fireEvent.keyDown(dialog, { key: "Escape" })
        expect(callbacks.onClose).toHaveBeenCalledOnce()
    })

    test("keeps active uploads visible and prevents closing", () => {
        const callbacks = props()
        render(<UploadPopup {...callbacks} isTransferring={true} uploadedFiles={42} />)
        expect(screen.getByRole("progressbar")).not.toHaveAttribute("value")
        expect(screen.getByRole("status")).toHaveTextContent("Uploading… 42 files uploaded")
        expect(screen.getByRole("button", { name: "Close" })).toBeDisabled()
        expect(screen.getByRole("button", { name: "Choose files" })).toBeDisabled()
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
        expect(callbacks.onClose).not.toHaveBeenCalled()
    })
})
