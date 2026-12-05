# Drives the CLI menu: bad input, enqueue 1->3, run simulation, exit.
file(WRITE ${CMAKE_CURRENT_BINARY_DIR}/cli_input.txt "abc\n3\n1\n3\n64\n3\n2\n2\n5\n5\n6\n")
execute_process(COMMAND ${CLI} 5 1 INPUT_FILE ${CMAKE_CURRENT_BINARY_DIR}/cli_input.txt
                OUTPUT_VARIABLE out RESULT_VARIABLE rc)
foreach(expected "Please enter a whole number" "Packet enqueued successfully" "source and destination must differ"
                 "Total Packets Routed: 1" "Exiting. Goodbye")
  string(FIND "${out}" "${expected}" pos)
  if(pos EQUAL -1)
    message(FATAL_ERROR "missing '${expected}' in CLI output:\n${out}")
  endif()
endforeach()
if(NOT rc EQUAL 0)
  message(FATAL_ERROR "CLI exited with ${rc}")
endif()
